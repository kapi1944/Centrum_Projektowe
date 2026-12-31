import { execFile } from 'node:child_process';
import { stat } from 'node:fs/promises';
import { dirname, isAbsolute } from 'node:path';
import type { KodBleduLokalnego, StanLokalnegoRepozytorium } from '@centrum-projektowe/contracts';

const limitCzasuGit = 5000;
const limitDlugosciSciezki = 1000;

class BladOdczytuLokalnego extends Error {
  kod: KodBleduLokalnego;
  kodWyjscia: number | string | null = null;
  constructor(kod: KodBleduLokalnego, komunikat: string) {
    super(komunikat);
    this.kod = kod;
  }
}

type Nadpisanie = [klucz: string, wartosc: string];

// Konfiguracja czytanego repozytorium może wskazywać programy, które git uruchamia przy zwykłym `status`.
const stalaOchrona: Nadpisanie[] = [['core.fsmonitor', 'false'], ['log.showSignature', 'false'], ['core.hooksPath', process.platform === 'win32' ? 'NUL' : '/dev/null']];

// Filtry zdefiniowane w samym repozytorium są wyłączane; globalne (np. Git LFS) należą do użytkownika i zostają.
async function wylaczenieFiltrow(sciezka: string): Promise<Nadpisanie[]> {
  let wyjscie: string;
  try {
    wyjscie = await uruchomGit(sciezka, ['config', '--show-scope', '--name-only', '--get-regexp', '^filter\\..*\\.(clean|smudge|process)$']);
  } catch (blad) {
    if (blad instanceof BladOdczytuLokalnego && blad.kodWyjscia === 1) return []; // brak filtrów
    throw blad;
  }
  const nazwy = new Set<string>();
  for (const linia of wyjscie.split('\n')) {
    const [zakres, klucz] = linia.trim().split('\t');
    if ((zakres === 'local' || zakres === 'worktree') && klucz) nazwy.add(klucz.slice('filter.'.length, klucz.lastIndexOf('.')));
  }
  return [...nazwy].flatMap((nazwa): Nadpisanie[] => [
    [`filter.${nazwa}.clean`, ''], [`filter.${nazwa}.smudge`, ''], [`filter.${nazwa}.process`, ''], [`filter.${nazwa}.required`, 'false'],
  ]);
}

// Wyłącznie polecenia odczytu. GIT_OPTIONAL_LOCKS=0 nie zapisuje indeksu przy `status`; LC_ALL=C ujednolica komunikaty.
// W niepełnym klonie git sam dociąga brakujące obiekty, także programem z core.sshCommand. GIT_NO_LAZY_FETCH działa od git 2.45,
// a GIT_ALLOW_PROTOCOL z nieistniejącym protokołem blokuje każdy transport także w starszych wersjach.
/** `tylkoTenFolder` nie pozwala szukać repozytorium w folderach nadrzędnych, gdy .git podanego folderu jest uszkodzony. */
export function uruchomGit(sciezka: string, argumenty: string[], nadpisania: Nadpisanie[] = [], tylkoTenFolder = false): Promise<string> {
  const ustawienia: Nadpisanie[] = [...stalaOchrona, ...nadpisania];
  // Zmienne GIT_CONFIG_* mają pierwszeństwo przed konfiguracją repozytorium i przyjmują także nazwy zawierające "=".
  const srodowisko: NodeJS.ProcessEnv = { ...process.env, GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0', GIT_NO_LAZY_FETCH: '1', GIT_ALLOW_PROTOCOL: 'brak', LC_ALL: 'C', GIT_CONFIG_COUNT: String(ustawienia.length),
    ...(tylkoTenFolder ? { GIT_CEILING_DIRECTORIES: dirname(sciezka) } : {}) };
  ustawienia.forEach(([klucz, wartosc], i) => {
    srodowisko[`GIT_CONFIG_KEY_${i}`] = klucz;
    srodowisko[`GIT_CONFIG_VALUE_${i}`] = wartosc;
  });
  return new Promise((rozwiaz, odrzuc) => {
    execFile('git', ['-C', sciezka, ...argumenty], {
      encoding: 'utf8',
      timeout: limitCzasuGit,
      windowsHide: true,
      maxBuffer: 2_000_000,
      env: srodowisko,
    }, (blad, wyjscie, bledy) => {
      if (!blad) {
        rozwiaz(wyjscie);
        return;
      }
      if ((blad as NodeJS.ErrnoException).code === 'ENOENT') {
        odrzuc(new BladOdczytuLokalnego('GIT_NIEDOSTEPNY', 'Nie znaleziono programu git w PATH. Zainstaluj Git for Windows.'));
        return;
      }
      if (String(bledy).includes('not a git repository')) {
        odrzuc(new BladOdczytuLokalnego('NIE_REPOZYTORIUM', 'Ten folder nie jest repozytorium Git.'));
        return;
      }
      const bladOdczytu = new BladOdczytuLokalnego('BLAD_ODCZYTU', 'Git nie może odczytać tego repozytorium. Sprawdź uprawnienia lub ustawienie safe.directory.');
      bladOdczytu.kodWyjscia = blad.code ?? null;
      odrzuc(bladOdczytu);
    });
  });
}

function sprawdzSciezke(wejscie: unknown): string {
  if (typeof wejscie !== 'string') throw new BladOdczytuLokalnego('NIEPOPRAWNA_SCIEZKA', 'Podaj bezwzględną ścieżkę folderu repozytorium.');
  const sciezka = wejscie.trim();
  if (!sciezka || sciezka.length > limitDlugosciSciezki || sciezka.includes('\0') || !isAbsolute(sciezka)) {
    throw new BladOdczytuLokalnego('NIEPOPRAWNA_SCIEZKA', 'Podaj bezwzględną ścieżkę folderu repozytorium.');
  }
  return sciezka;
}

async function sprawdzKatalog(sciezka: string): Promise<void> {
  try {
    if (!(await stat(sciezka)).isDirectory()) throw new Error('Nie katalog.');
  } catch {
    throw new BladOdczytuLokalnego('NIE_ISTNIEJE', 'Folder nie istnieje albo nie jest katalogiem.');
  }
}

// Usuwa dane logowania z adresu (np. token w https://użytkownik:token@host), zanim trafią do odpowiedzi.
export function usunDaneLogowania(adres: string): string {
  return adres.replace(/^([a-z][a-z0-9+.-]*:\/\/)[^@/]+@/i, '$1');
}

async function odczytajZdalny(sciezka: string): Promise<string | null> {
  try {
    const adres = (await uruchomGit(sciezka, ['remote', 'get-url', 'origin'])).trim();
    return adres ? usunDaneLogowania(adres) : null;
  } catch {
    return null;
  }
}

function liczbaZPrzesunieciem(tekst: string): number | null {
  return /^[+-]\d+$/.test(tekst) ? Math.abs(Number(tekst)) : null;
}

// Nagłówki `git status --porcelain=v2 --branch` podają gałąź, HEAD i przesunięcie względem lokalnej referencji upstream.
function analizujStatus(wyjscie: string) {
  let commitSha: string | null = null;
  let galaz: string | null = null;
  let upstream: string | null = null;
  let doPrzodu: number | null = null;
  let zaZdalnym: number | null = null;
  let zmiany = 0;
  let nieSledzone = 0;
  for (const linia of wyjscie.split('\n')) {
    if (linia.startsWith('# branch.oid ')) {
      const oid = linia.slice('# branch.oid '.length).trim();
      commitSha = oid === '(initial)' ? null : oid;
    } else if (linia.startsWith('# branch.head ')) {
      const head = linia.slice('# branch.head '.length).trim();
      galaz = head === '(detached)' ? null : head;
    } else if (linia.startsWith('# branch.upstream ')) {
      upstream = linia.slice('# branch.upstream '.length).trim();
    } else if (linia.startsWith('# branch.ab ')) {
      const [plus, minus] = linia.slice('# branch.ab '.length).trim().split(' ');
      doPrzodu = liczbaZPrzesunieciem(plus ?? '');
      zaZdalnym = liczbaZPrzesunieciem(minus ?? '');
    } else if (/^[12u] /.test(linia)) {
      zmiany += 1;
    } else if (linia.startsWith('? ')) {
      nieSledzone += 1;
    }
  }
  return { commitSha, galaz, upstream, doPrzodu, zaZdalnym, zmiany, nieSledzone };
}

async function odczytajStan(sciezka: string, zegar: () => Date): Promise<StanLokalnegoRepozytorium> {
  const wewnatrz = (await uruchomGit(sciezka, ['rev-parse', '--is-inside-work-tree'])).trim();
  if (wewnatrz !== 'true') throw new BladOdczytuLokalnego('NIE_REPOZYTORIUM', 'Ten folder nie jest roboczą kopią repozytorium Git.');
  const korzen = (await uruchomGit(sciezka, ['rev-parse', '--show-toplevel'])).trim();
  const status = analizujStatus(await uruchomGit(sciezka, ['status', '--porcelain=v2', '--branch', '--ignore-submodules=dirty'], await wylaczenieFiltrow(sciezka)));
  return {
    status: 'ODCZYTANO',
    sciezka: korzen,
    galaz: status.galaz,
    commitSha: status.commitSha,
    zmiany: status.zmiany,
    nieSledzone: status.nieSledzone,
    upstream: status.upstream,
    doPrzodu: status.doPrzodu,
    zaZdalnym: status.zaZdalnym,
    zdalnyUrl: await odczytajZdalny(sciezka),
    czas: zegar().toISOString(),
  };
}

// Zwraca wynik także dla błędów domenowych; nigdy nie przekazuje surowych komunikatów systemu ani git.
export async function odczytajLokalneRepozytorium(wejscie: unknown, zegar: () => Date = () => new Date()): Promise<StanLokalnegoRepozytorium> {
  try {
    const sciezka = sprawdzSciezke(wejscie);
    await sprawdzKatalog(sciezka);
    return await odczytajStan(sciezka, zegar);
  } catch (blad) {
    if (blad instanceof BladOdczytuLokalnego) return { status: 'BLAD', kod: blad.kod, komunikat: blad.message };
    return { status: 'BLAD', kod: 'BLAD_ODCZYTU', komunikat: 'Nie udało się odczytać repozytorium lokalnie.' };
  }
}
