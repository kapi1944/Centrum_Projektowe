import { lstat, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { uruchomGit } from './lokalneRepozytorium.ts';

// Odczyt repozytorium, które może być spreparowane. Git nie otwiera jego katalogu .git, więc nie wczytuje jego ustawień (include, core.*,
// extensions.*), które mogą kierować na udział sieciowy. Gałęzie czyta ten moduł, a Git dostaje własny pusty katalog i sam magazyn obiektów.

// Pliki .git, commondir i gałęzi mają jeden wiersz; packed-refs rośnie z liczbą gałęzi.
const limitWiersza = 4096;
const limitSpakowanych = 20_000_000;

/** Ścieżka UNC, także w zapisie `\??\UNC\…`: samo sprawdzenie takiego pliku łączy się z obcym serwerem. */
export const czySieciowa = (sciezka: string) => /^\s*(?:[\\/]{2}|[\\/]\?\?[\\/])/.test(sciezka);

export interface Galaz { ref: string; commit: string }
export interface RepozytoriumIzolowane { katalogGit: string; galezie: Galaz[]; nieczytelne: string[]; git: (argumenty: string[]) => Promise<string>; zamknij: () => Promise<void> }
export type WynikOtwarcia = { stan: 'OTWARTE'; repozytorium: RepozytoriumIzolowane } | { stan: 'BRAK_GIT' | 'ZEWNETRZNE' | 'REFTABLE' };

class OdwolanieZewnetrzne extends Error {}

async function rodzaj(sciezka: string): Promise<'katalog' | 'plik' | 'brak'> {
  let stan;
  try { stan = await lstat(sciezka); } catch { return 'brak'; } // lstat nie wchodzi w cel dowiązania
  if (stan.isSymbolicLink()) throw new OdwolanieZewnetrzne();
  return stan.isDirectory() ? 'katalog' : 'plik';
}
/** Brak pliku to pusta treść, a zbyt duży plik to `null`. */
async function tresc(plik: string, limit = limitWiersza): Promise<string | null> {
  if (await rodzaj(plik) !== 'plik') return '';
  return (await lstat(plik)).size > limit ? null : readFile(plik, 'utf8');
}

/** Cel z pliku `.git` lub `commondir`. Dowiązanie po drodze jest dozwolone tylko nad folderem, który wskazał sam użytkownik. */
async function przejdz(folder: string, skad: string, cel: string): Promise<string> {
  if (czySieciowa(cel)) throw new OdwolanieZewnetrzne();
  const pelna = resolve(skad, cel);
  const miejsca: string[] = [];
  for (let miejsce = pelna; dirname(miejsce) !== miejsce; miejsce = dirname(miejsce)) miejsca.unshift(miejsce);
  // Od góry, żeby nie zajrzeć za dowiązanie, zanim zostanie rozpoznane.
  for (const miejsce of miejsca) {
    const doFolderu = relative(miejsce, folder);
    const nadFolderem = !doFolderu.startsWith('..') && !isAbsolute(doFolderu);
    if (!nadFolderem) await rodzaj(miejsce);
  }
  return pelna;
}

/** Wszystkie pliki katalogu; dowiązanie w dowolnym miejscu przerywa odczyt. */
async function plikiKatalogu(katalog: string): Promise<string[]> {
  if (await rodzaj(katalog) !== 'katalog') return [];
  const wpisy = await readdir(katalog, { recursive: true, withFileTypes: true });
  // Pliki OneDrive też są zgłaszane jako dowiązania, więc rozstrzyga lstat.
  for (const wpis of wpisy) if (wpis.isSymbolicLink()) await rodzaj(join(wpis.parentPath, wpis.name));
  return wpisy.filter((wpis) => !wpis.isDirectory()).map((wpis) => join(wpis.parentPath, wpis.name));
}

const wzorSha = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/;
const czyCzytana = (ref: string) => /^refs\/(?:heads|remotes\/origin)\/./.test(ref) && !ref.endsWith('/HEAD') && !ref.endsWith('.lock');

async function odczytajGalezie(glowny: string): Promise<{ galezie: Galaz[]; nieczytelne: string[] }> {
  const wartosci = new Map<string, string>();
  const spakowane = await tresc(join(glowny, 'packed-refs'), limitSpakowanych);
  if (spakowane === null) throw new Error('Zbyt duży plik packed-refs.');
  for (const linia of spakowane.split(/\r?\n/)) {
    const [, commit, ref] = /^([a-f0-9]+) (refs\/.+)$/.exec(linia) ?? [];
    if (commit && ref) wartosci.set(ref, commit);
  }
  // Osobny plik gałęzi jest nowszy niż jej wpis w packed-refs.
  for (const plik of await plikiKatalogu(join(glowny, 'refs'))) {
    const ref = relative(glowny, plik).replaceAll('\\', '/');
    if (czyCzytana(ref)) wartosci.set(ref, (await tresc(plik) ?? '').trim());
  }
  const galezie: Galaz[] = [];
  const nieczytelne: string[] = [];
  for (const [ref, zapis] of wartosci) {
    if (!czyCzytana(ref)) continue;
    let commit: string | undefined = zapis;
    for (let krok = 0; krok < 5 && commit?.startsWith('ref: '); krok += 1) commit = wartosci.get(commit.slice('ref: '.length));
    if (commit && wzorSha.test(commit)) galezie.push({ ref, commit }); else nieczytelne.push(ref);
  }
  // Kolejność `git for-each-ref`: bajty pełnej nazwy.
  galezie.sort((a, b) => Buffer.compare(Buffer.from(a.ref), Buffer.from(b.ref)));
  return { galezie, nieczytelne };
}

/** Własny katalog Gita wskazujący tylko magazyn obiektów. Bez zdalnych i ustawień Git nie ma skąd dociągać brakujących obiektów. */
async function przygotujGit(obiekty: string, sha256: boolean) {
  const katalog = await mkdtemp(join(tmpdir(), 'centrum-git-'));
  await mkdir(join(katalog, 'refs'));
  await writeFile(join(katalog, 'HEAD'), 'ref: refs/heads/main\n');
  await writeFile(join(katalog, 'config'), `[core]\n\trepositoryformatversion = ${sha256 ? 1 : 0}\n\tbare = true\n${sha256 ? '[extensions]\n\tobjectFormat = sha256\n' : ''}`);
  return {
    git: (argumenty: string[]) => uruchomGit(katalog, argumenty, [], { GIT_DIR: katalog, GIT_OBJECT_DIRECTORY: obiekty }),
    // Po przerwanym odczycie Git może jeszcze przez chwilę trzymać katalog; pozostawiony pusty katalog tymczasowy nie jest błędem odczytu.
    zamknij: () => rm(katalog, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => undefined),
  };
}

/** Otwiera repozytorium, którego głównym folderem jest `folder`; po odczycie wywołaj `zamknij`. Nie rozpoznaje mapowanego dysku sieciowego (np. Z:). */
export async function otworzIzolowane(folder: string): Promise<WynikOtwarcia> {
  try {
    const wejscie = join(folder, '.git');
    const typ = await rodzaj(wejscie);
    let katalog = wejscie;
    if (typ === 'plik') { // osobny worktree albo podmoduł
      const cel = /^gitdir: ([^\r\n]+)[\r\n]*$/.exec(await tresc(wejscie) ?? '')?.[1];
      if (!cel) return { stan: 'BRAK_GIT' };
      katalog = await przejdz(folder, folder, cel);
    }
    if (typ === 'brak' || await rodzaj(join(katalog, 'HEAD')) !== 'plik') return { stan: 'BRAK_GIT' };
    const wspolny = (await tresc(join(katalog, 'commondir')))?.replace(/[\r\n]+$/, '');
    if (wspolny === undefined) return { stan: 'BRAK_GIT' };
    const glowny = wspolny ? await przejdz(folder, katalog, wspolny) : katalog;
    if (await rodzaj(join(glowny, 'reftable')) === 'katalog') return { stan: 'REFTABLE' };
    const obiekty = join(glowny, 'objects');
    if (await rodzaj(obiekty) !== 'katalog' || await rodzaj(join(glowny, 'refs')) !== 'katalog') return { stan: 'BRAK_GIT' };
    await plikiKatalogu(obiekty);
    // Pożyczone obiekty to jedyny odsyłacz, za którym Git poszedłby z samego magazynu.
    if ((await tresc(join(obiekty, 'info', 'alternates')))?.trim() !== '') return { stan: 'ZEWNETRZNE' };
    const odczyt = await odczytajGalezie(glowny);
    return { stan: 'OTWARTE', repozytorium: { katalogGit: glowny, ...odczyt, ...await przygotujGit(obiekty, odczyt.galezie[0]?.commit.length === 64) } };
  } catch (blad) {
    if (blad instanceof OdwolanieZewnetrzne) return { stan: 'ZEWNETRZNE' };
    throw blad;
  }
}
