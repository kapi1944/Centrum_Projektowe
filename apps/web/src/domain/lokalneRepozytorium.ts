// Kształt odpowiedzi lokalnego Huba (`POST /repozytorium/status`). Kontrakt: packages/contracts.
export type KodBleduLokalnego = 'NIEPOPRAWNA_SCIEZKA' | 'NIE_ISTNIEJE' | 'NIE_REPOZYTORIUM' | 'GIT_NIEDOSTEPNY' | 'BLAD_ODCZYTU';

export interface OdczytLokalny {
  status: 'ODCZYTANO';
  sciezka: string;
  galaz: string | null;
  commitSha: string | null;
  zmiany: number;
  nieSledzone: number;
  upstream: string | null;
  doPrzodu: number | null;
  zaZdalnym: number | null;
  zdalnyUrl: string | null;
  czas: string;
}

export type WynikSprawdzeniaLokalnego =
  | OdczytLokalny
  | { status: 'BLAD'; kod: KodBleduLokalnego; komunikat: string }
  | { status: 'HUB_NIEDOSTEPNY'; komunikat: string };

export type ZgodnoscZGitHub = 'ZGODNY' | 'ROZNY' | 'INNA_GALAZ' | 'BRAK_COMMITU' | 'BRAK_OBSERWACJI';

const kodyBledow: KodBleduLokalnego[] = ['NIEPOPRAWNA_SCIEZKA', 'NIE_ISTNIEJE', 'NIE_REPOZYTORIUM', 'GIT_NIEDOSTEPNY', 'BLAD_ODCZYTU'];

function rekord(wartosc: unknown): wartosc is Record<string, unknown> {
  return !!wartosc && typeof wartosc === 'object' && !Array.isArray(wartosc);
}
function tekst(wartosc: unknown): wartosc is string {
  return typeof wartosc === 'string';
}
function tekstLubNull(wartosc: unknown): wartosc is string | null {
  return wartosc === null || tekst(wartosc);
}
function liczba(wartosc: unknown): wartosc is number {
  return Number.isSafeInteger(wartosc) && (wartosc as number) >= 0;
}
function liczbaLubNull(wartosc: unknown): wartosc is number | null {
  return wartosc === null || liczba(wartosc);
}

// Waliduje odpowiedź z Hubu przed użyciem w UI. Niepoprawny kształt nie jest pokazywany jako wynik.
export function sprawdzWynikLokalny(wartosc: unknown): WynikSprawdzeniaLokalnego {
  if (!rekord(wartosc)) throw new Error('Lokalny Hub zwrócił niepoprawną odpowiedź.');
  if (wartosc.status === 'BLAD') {
    if (!kodyBledow.includes(wartosc.kod as KodBleduLokalnego) || !tekst(wartosc.komunikat)) throw new Error('Lokalny Hub zwrócił niepoprawny błąd.');
    return { status: 'BLAD', kod: wartosc.kod as KodBleduLokalnego, komunikat: wartosc.komunikat };
  }
  if (wartosc.status !== 'ODCZYTANO' || !tekst(wartosc.sciezka) || !tekstLubNull(wartosc.galaz) || !tekstLubNull(wartosc.commitSha)
    || !liczbaLubNull(wartosc.doPrzodu) || !liczbaLubNull(wartosc.zaZdalnym) || !tekstLubNull(wartosc.upstream) || !tekstLubNull(wartosc.zdalnyUrl)
    || !liczba(wartosc.zmiany) || !liczba(wartosc.nieSledzone) || !tekst(wartosc.czas)) {
    throw new Error('Lokalny Hub zwrócił niepoprawną odpowiedź.');
  }
  return {
    status: 'ODCZYTANO', sciezka: wartosc.sciezka, galaz: wartosc.galaz, commitSha: wartosc.commitSha, zmiany: wartosc.zmiany,
    nieSledzone: wartosc.nieSledzone, upstream: wartosc.upstream, doPrzodu: wartosc.doPrzodu, zaZdalnym: wartosc.zaZdalnym,
    zdalnyUrl: wartosc.zdalnyUrl, czas: wartosc.czas,
  };
}

// Porównuje lokalny HEAD z ostatnią obserwacją GitHub tej samej gałęzi domyślnej. Nie pobiera niczego z sieci.
export function zgodnoscZGitHub(odczyt: OdczytLokalny, domyslnaGalaz: string | undefined, commitGitHub: string | undefined): ZgodnoscZGitHub {
  if (!commitGitHub || !domyslnaGalaz) return 'BRAK_OBSERWACJI';
  if (!odczyt.commitSha) return 'BRAK_COMMITU';
  if (odczyt.galaz !== domyslnaGalaz) return 'INNA_GALAZ';
  return odczyt.commitSha === commitGitHub ? 'ZGODNY' : 'ROZNY';
}
