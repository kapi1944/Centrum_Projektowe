import { lstat, readdir, readFile, realpath } from 'node:fs/promises';
import { basename, isAbsolute, join, resolve } from 'node:path';
import type { WynikSkanu, ZnalezioneRepozytorium } from '@centrum-projektowe/contracts';
import { odczytajLokalneRepozytorium, uruchomGit } from './lokalneRepozytorium.ts';

const limitKatalogow = 10;
const limitGlebokosci = 2;
const limitRepozytoriow = 200;
const pomijane = new Set(['node_modules', '$RECYCLE.BIN', 'System Volume Information']);

const manifesty: [RegExp, string][] = [
  [/(^|\/)package\.json$/, 'Node.js'], [/(^|\/)tsconfig[^/]*\.json$/, 'TypeScript'], [/(^|\/)(pyproject\.toml|requirements[^/]*\.txt|setup\.py)$/, 'Python'],
  [/(^|\/)Cargo\.toml$/, 'Rust'], [/(^|\/)go\.mod$/, 'Go'], [/\.(csproj|sln|slnx)$/, '.NET'], [/(^|\/)build\.gradle(\.kts)?$/, 'Gradle'],
  [/(^|\/)AndroidManifest\.xml$/, 'Android'], [/(^|\/)pubspec\.yaml$/, 'Flutter'], [/(^|\/)composer\.json$/, 'PHP'],
  [/(^|\/)Dockerfile$/, 'Docker'], [/^\.github\/workflows\/.+\.ya?ml$/, 'GitHub Actions'],
];
const zaleznosciNode: Record<string, string> = { react: 'React', next: 'Next.js', vue: 'Vue', svelte: 'Svelte', electron: 'Electron', vite: 'Vite', express: 'Express', '@tauri-apps/api': 'Tauri' };
const dokumenty = /^(readme|agents|claude|roadmap|changelog|contributing|architecture|todo)[^/]*\.(md|txt|rst)$/i;

// Windows nie rozróżnia wielkości liter w ścieżkach.
const kluczSciezki = (sciezka: string) => process.platform === 'win32' ? resolve(sciezka).toLowerCase() : resolve(sciezka);
interface Znalezione { sciezka: string; rodzaj: ZnalezioneRepozytorium['rodzaj'] }

async function sprobuj(sciezka: string, argumenty: string[]): Promise<string | null> {
  try { return (await uruchomGit(sciezka, argumenty)).trim() || null; } catch { return null; }
}

async function glownaGalaz(sciezka: string): Promise<string | null> {
  const zdalna = await sprobuj(sciezka, ['symbolic-ref', '--quiet', '--short', 'refs/remotes/origin/HEAD']);
  if (zdalna) return zdalna.replace(/^origin\//, '');
  for (const nazwa of ['main', 'master']) if (await sprobuj(sciezka, ['rev-parse', '--verify', '--quiet', `refs/heads/${nazwa}`])) return nazwa;
  return null;
}

async function technologieNode(sciezka: string, pliki: string[]): Promise<string[]> {
  const wynik: string[] = [];
  for (const plik of pliki.filter((nazwa) => /(^|\/)package\.json$/.test(nazwa)).slice(0, 10)) {
    try {
      const pelna = join(sciezka, plik);
      const stan = await lstat(pelna);
      if (!stan.isFile() || stan.size > 200_000) continue;
      const manifest = JSON.parse(await readFile(pelna, 'utf8')) as Record<string, unknown>;
      const nazwy = Object.keys({ ...(manifest.dependencies as object), ...(manifest.devDependencies as object) });
      wynik.push(...Object.entries(zaleznosciNode).filter(([pakiet]) => nazwy.includes(pakiet)).map(([, etykieta]) => etykieta));
    } catch { /* nieczytelny manifest nie przerywa skanu */ }
  }
  return wynik;
}

async function opiszRepozytorium(sciezka: string, rodzaj: ZnalezioneRepozytorium['rodzaj']): Promise<ZnalezioneRepozytorium | string> {
  const stan = await odczytajLokalneRepozytorium(sciezka);
  if (stan.status === 'BLAD') return `${sciezka}: ${stan.komunikat}`;
  // Przy uszkodzonym .git program git odpowiada stanem repozytorium nadrzędnego.
  if (kluczSciezki(await realpath(stan.sciezka)) !== kluczSciezki(await realpath(sciezka))) return `${sciezka}: folder .git jest uszkodzony.`;
  const [galaz, ostatniCommit, sledzone] = await Promise.all([
    glownaGalaz(sciezka), sprobuj(sciezka, ['log', '-1', '--format=%cI']),
    sprobuj(sciezka, ['-c', 'core.quotePath=false', 'ls-files']),
  ]);
  const pliki = (sledzone ?? '').split('\n');
  const technologie = manifesty.filter(([wzor]) => pliki.some((plik) => wzor.test(plik))).map(([, nazwa]) => nazwa);
  if (!technologie.includes('Python') && pliki.some((plik) => plik.endsWith('.py'))) technologie.push('Python');
  if (!technologie.includes('Node.js') && pliki.some((plik) => plik.endsWith('.html'))) technologie.push('HTML');
  const dokumentacja = pliki.filter((plik) => dokumenty.test(plik)).slice(0, 8);
  if (pliki.some((plik) => plik.startsWith('docs/'))) dokumentacja.push('docs/');
  return {
    sciezka, folder: basename(sciezka), rodzaj, zdalnyUrl: stan.zdalnyUrl, glownaGalaz: galaz, galaz: stan.galaz, commitSha: stan.commitSha,
    ostatniCommit, zmiany: stan.zmiany, nieSledzone: stan.nieSledzone,
    technologie: [...new Set([...technologie, ...await technologieNode(sciezka, pliki)])], dokumentacja,
  };
}

async function szukaj(katalog: string, glebokosc: number, znalezione: Map<string, Znalezione>): Promise<void> {
  if (znalezione.size >= limitRepozytoriow) return;
  const wpisy = await readdir(katalog, { withFileTypes: true });
  const git = wpisy.find((wpis) => wpis.name === '.git');
  if (git) {
    // W dodatkowym worktree .git jest plikiem wskazującym repozytorium główne.
    znalezione.set(kluczSciezki(katalog), { sciezka: katalog, rodzaj: git.isDirectory() ? 'REPOZYTORIUM' : 'WORKTREE' });
    return;
  }
  if (glebokosc >= limitGlebokosci) return;
  for (const wpis of wpisy) {
    // isDirectory() jest fałszywe dla dowiązań, więc skan nie wychodzi poza wskazany katalog.
    if (!wpis.isDirectory() || wpis.name.startsWith('.') || pomijane.has(wpis.name)) continue;
    try { await szukaj(join(katalog, wpis.name), glebokosc + 1, znalezione); } catch { /* brak dostępu do podkatalogu */ }
  }
}

/** Szuka repozytoriów w katalogu i do dwóch poziomów niżej. Niczego nie zapisuje i nie pobiera z sieci. */
export async function skanujKatalogi(wejscie: unknown): Promise<WynikSkanu | { status: 'BLAD'; komunikat: string }> {
  const katalogi = typeof wejscie === 'object' && wejscie !== null ? (wejscie as Record<string, unknown>).katalogi : undefined;
  if (!Array.isArray(katalogi) || !katalogi.length || katalogi.length > limitKatalogow
    || !katalogi.every((k): k is string => typeof k === 'string' && k.length <= 1000 && !k.includes('\0') && isAbsolute(k.trim()))) {
    return { status: 'BLAD', komunikat: `Podaj od 1 do ${limitKatalogow} bezwzględnych ścieżek katalogów.` };
  }
  const znalezione = new Map<string, Znalezione>();
  const ostrzezenia: string[] = [];
  for (const katalog of new Set(katalogi.map((k) => resolve(k.trim())))) {
    try { await szukaj(katalog, 0, znalezione); } catch { ostrzezenia.push(`${katalog}: folder nie istnieje albo brak dostępu.`); }
  }
  if (znalezione.size >= limitRepozytoriow) ostrzezenia.push(`Skan zatrzymano na ${limitRepozytoriow} repozytoriach. Podaj węższy katalog.`);
  const repozytoria: ZnalezioneRepozytorium[] = [];
  const lista = [...znalezione.values()];
  for (let i = 0; i < lista.length; i += 4) {
    for (const wynik of await Promise.all(lista.slice(i, i + 4).map(({ sciezka, rodzaj }) => opiszRepozytorium(sciezka, rodzaj)))) {
      if (typeof wynik === 'string') ostrzezenia.push(wynik); else repozytoria.push(wynik);
    }
  }
  repozytoria.sort((a, b) => a.folder.localeCompare(b.folder, 'pl') || a.sciezka.localeCompare(b.sciezka));
  return { status: 'ODCZYTANO', repozytoria, ostrzezenia };
}
