import { lstat, readdir, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { uruchomGit } from './lokalneRepozytorium.ts';

/** Ścieżka UNC, także w zapisie `\??\UNC\…`: samo sprawdzenie takiego pliku łączy się z obcym serwerem. */
export const czySieciowa = (sciezka: string) => /^\s*(?:[\\/]{2}|[\\/]\?\?[\\/])/.test(sciezka);

export type OdwolaniaGit = { stan: 'LOKALNE'; katalogGit: string } | { stan: 'BRAK_GIT' | 'ZEWNETRZNE' };

/** Brak pliku to pusta treść; każdy inny błąd przerywa kontrolę, bo Git mógłby ten plik przeczytać. */
async function tresc(plik: string): Promise<string> {
  try { return await readFile(plik, 'utf8'); } catch (blad) {
    if (['ENOENT', 'ENOTDIR'].includes((blad as NodeJS.ErrnoException).code ?? '')) return '';
    throw blad;
  }
}
async function rodzaj(sciezka: string): Promise<'katalog' | 'plik' | 'dowiazanie' | 'brak'> {
  try {
    const stan = await lstat(sciezka); // lstat nie wchodzi w cel dowiązania
    return stan.isSymbolicLink() ? 'dowiazanie' : stan.isDirectory() ? 'katalog' : 'plik';
  } catch { return 'brak'; }
}
async function maDowiazania(katalog: string): Promise<boolean> {
  const wpisy = await readdir(katalog, { recursive: true, withFileTypes: true });
  // Pliki OneDrive też są zgłaszane jako dowiązania, więc rozstrzyga lstat.
  for (const wpis of wpisy) if (wpis.isSymbolicLink() && await rodzaj(join(wpis.parentPath, wpis.name)) === 'dowiazanie') return true;
  return false;
}

/** Plik czyta sam Git, ale bez dołączania innych i spoza repozytorium, więc wynik jest dokładnie tym, co zobaczy później. */
async function podejrzanaKonfiguracja(plik: string): Promise<boolean> {
  if (await rodzaj(plik) === 'brak') return false;
  const wpisy = (await uruchomGit(tmpdir(), ['config', '--file', plik, '--no-includes', '--list', '-z'])).split('\0').filter(Boolean);
  return wpisy.some((wpis) => {
    const koniec = wpis.indexOf('\n');
    const klucz = (koniec < 0 ? wpis : wpis.slice(0, koniec)).toLowerCase();
    const wartosc = koniec < 0 ? '' : wpis.slice(koniec + 1);
    if (/^include(?:if)?\./.test(klucz)) return true;
    // Inny magazyn gałęzi może mieć własny adres (files://…).
    if (klucz === 'extensions.refstorage') return wartosc !== 'files';
    // Adres zdalny Git tylko odczytuje jako tekst; łączy się dopiero przy pobieraniu.
    return czySieciowa(wartosc) && !/^(?:remote|submodule)\..*\.(?:push)?url$/.test(klucz);
  });
}

/**
 * Sprawdza, zanim Git otworzy repozytorium, czy jego `.git` nie prowadzi gdzie indziej, np. na udział sieciowy.
 * Nie próbuje oceniać celu: dowiązania, dołączone ustawienia i pożyczone obiekty (alternates) są odrzucane w całości.
 * Nie wykrywa mapowanego dysku sieciowego (np. Z:), bo wygląda jak lokalny; taki dysk podłączył sam użytkownik.
 */
export async function sprawdzOdwolaniaGit(folder: string): Promise<OdwolaniaGit> {
  const wejscie = join(folder, '.git');
  const typ = await rodzaj(wejscie);
  if (typ === 'brak') return { stan: 'BRAK_GIT' };
  if (typ === 'dowiazanie') return { stan: 'ZEWNETRZNE' };
  let katalog = wejscie;
  if (typ === 'plik') { // osobny worktree albo podmoduł
    const cel = /^gitdir: ([^\r\n]+)[\r\n]*$/.exec(await tresc(wejscie))?.[1];
    if (!cel) return { stan: 'BRAK_GIT' };
    if (czySieciowa(cel)) return { stan: 'ZEWNETRZNE' };
    katalog = resolve(folder, cel);
  }
  if (await rodzaj(katalog) !== 'katalog') return { stan: 'BRAK_GIT' };
  if (await rodzaj(join(katalog, 'commondir')) === 'dowiazanie') return { stan: 'ZEWNETRZNE' };
  const wspolny = (await tresc(join(katalog, 'commondir'))).replace(/[\r\n]+$/, '');
  if (czySieciowa(wspolny)) return { stan: 'ZEWNETRZNE' };
  const glowny = wspolny ? resolve(katalog, wspolny) : katalog;

  const pliki = [katalog, glowny].flatMap((miejsce) => ['HEAD', 'config', 'config.worktree', 'packed-refs', 'shallow', 'info', 'objects', 'refs'].map((nazwa) => join(miejsce, nazwa)));
  if ((await Promise.all([glowny, ...pliki].map(rodzaj))).includes('dowiazanie')) return { stan: 'ZEWNETRZNE' };
  if (await rodzaj(join(glowny, 'objects')) !== 'katalog' || await rodzaj(join(glowny, 'refs')) !== 'katalog') return { stan: 'BRAK_GIT' };
  if (await maDowiazania(join(glowny, 'refs')) || await maDowiazania(join(glowny, 'objects'))) return { stan: 'ZEWNETRZNE' };
  if ((await tresc(join(glowny, 'objects', 'info', 'alternates'))).trim()) return { stan: 'ZEWNETRZNE' };
  for (const plik of new Set([join(glowny, 'config'), join(glowny, 'config.worktree'), join(katalog, 'config.worktree')])) if (await podejrzanaKonfiguracja(plik)) return { stan: 'ZEWNETRZNE' };
  return { stan: 'LOKALNE', katalogGit: glowny };
}
