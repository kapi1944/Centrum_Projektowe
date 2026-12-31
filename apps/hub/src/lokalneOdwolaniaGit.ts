import { lstat, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

/** Ścieżka UNC: samo sprawdzenie takiego pliku łączy się z obcym serwerem. */
export const czySieciowa = (sciezka: string) => /^\s*"?[\\/]{2}/.test(sciezka);

async function tresc(plik: string): Promise<string> {
  try { return await readFile(plik, 'utf8'); } catch { return ''; }
}
async function rodzaj(sciezka: string): Promise<'katalog' | 'plik' | 'dowiazanie' | 'brak'> {
  try {
    const stan = await lstat(sciezka); // lstat nie wchodzi w cel dowiązania
    return stan.isSymbolicLink() ? 'dowiazanie' : stan.isDirectory() ? 'katalog' : 'plik';
  } catch { return 'brak'; }
}

/** Dołączane pliki mogą prowadzić dokądkolwiek, więc nie są śledzone. Adres zdalny git tylko odczytuje jako tekst. */
function podejrzanaKonfiguracja(konfiguracja: string): boolean {
  return konfiguracja.replace(/\\\r?\n/g, '').replaceAll('"', '').split('\n').some((linia) => /^\s*\[\s*include/i.test(linia)
    || (/=\s*[\\/]{2}/.test(linia) && !/^\s*(?:\[[^\]]*\]\s*)?(?:push)?url\s*=/i.test(linia)));
}

/**
 * Sprawdza bez uruchamiania Gita, czy `.git` podanego folderu nie odsyła na udział sieciowy.
 * Nie wykrywa mapowanego dysku sieciowego (np. Z:), bo wygląda jak lokalny; taki dysk podłączył sam użytkownik.
 */
export async function sprawdzOdwolaniaGit(folder: string): Promise<'LOKALNE' | 'BRAK_GIT' | 'ZEWNETRZNE'> {
  const wejscie = join(folder, '.git');
  const typ = await rodzaj(wejscie);
  if (typ === 'brak') return 'BRAK_GIT';
  if (typ === 'dowiazanie') return 'ZEWNETRZNE';
  let katalog = wejscie;
  if (typ === 'plik') { // osobny worktree albo podmoduł
    const cel = /^gitdir: (.+?)\s*$/m.exec(await tresc(wejscie))?.[1];
    if (!cel) return 'BRAK_GIT';
    if (czySieciowa(cel)) return 'ZEWNETRZNE';
    katalog = resolve(folder, cel);
  }
  const wspolny = (await tresc(join(katalog, 'commondir'))).trim();
  if (czySieciowa(wspolny)) return 'ZEWNETRZNE';
  const glowny = wspolny ? resolve(katalog, wspolny) : katalog;
  // Bez tych plików git szukałby repozytorium w folderach nadrzędnych, których ta kontrola nie obejmuje.
  if (await rodzaj(join(katalog, 'HEAD')) === 'brak' || await rodzaj(join(glowny, 'objects')) === 'brak' || await rodzaj(join(glowny, 'refs')) === 'brak') return 'BRAK_GIT';
  const pozycje = [katalog, glowny, join(katalog, 'HEAD'), ...['config', 'config.worktree', 'packed-refs', 'refs', 'refs/heads', 'refs/remotes', 'objects', 'objects/info', 'objects/pack'].map((nazwa) => join(glowny, nazwa)), join(katalog, 'config.worktree')];
  if ((await Promise.all(pozycje.map(rodzaj))).includes('dowiazanie')) return 'ZEWNETRZNE';
  for (const plik of [join(glowny, 'config'), join(glowny, 'config.worktree'), join(katalog, 'config.worktree')]) if (podejrzanaKonfiguracja(await tresc(plik))) return 'ZEWNETRZNE';

  const magazyny = [join(glowny, 'objects')];
  for (let i = 0; i < magazyny.length; i += 1) {
    if (i >= 20) return 'ZEWNETRZNE';
    for (const linia of (await tresc(join(magazyny[i], 'info', 'alternates'))).split('\n').map((wpis) => wpis.trim().replaceAll('"', '')).filter((wpis) => wpis && !wpis.startsWith('#'))) {
      if (czySieciowa(linia)) return 'ZEWNETRZNE';
      const kolejny = resolve(magazyny[i], linia);
      if (!magazyny.includes(kolejny)) magazyny.push(kolejny);
    }
  }
  return 'LOKALNE';
}
