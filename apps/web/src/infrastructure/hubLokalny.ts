import type { BladHuba, HubLokalny, OpisKopii } from '../domain/hubLokalny';
import type { ZnalezioneRepozytorium } from '../domain/importProjektow';
import { statusyZadania, wynikiKontroli, type CzytnikZadanAgentow, type ZadanieAgenta } from '../domain/zadaniaAgentow';
import { adresLokalnegoHuba } from './lokalneRepozytoriumHub';

const brakHuba = 'Lokalny Hub nie odpowiada. Uruchom Centrum skrótem z pulpitu.';
const zlaOdpowiedz = 'Lokalny Hub zwrócił niepoprawną odpowiedź. Uruchom Centrum ponownie, aby zaktualizować Hub.';

function rekord(wartosc: unknown): wartosc is Record<string, unknown> { return !!wartosc && typeof wartosc === 'object' && !Array.isArray(wartosc); }
const tekst = (wartosc: unknown): wartosc is string => typeof wartosc === 'string';
const tekstLubNull = (wartosc: unknown) => wartosc === null || tekst(wartosc);
const liczba = (wartosc: unknown) => Number.isSafeInteger(wartosc) && (wartosc as number) >= 0;
const listaTekstow = (wartosc: unknown) => Array.isArray(wartosc) && wartosc.every(tekst);

function opisKopii(wartosc: unknown): wartosc is OpisKopii {
  return rekord(wartosc) && tekst(wartosc.nazwa) && tekst(wartosc.zapisano) && Number.isFinite(Date.parse(wartosc.zapisano)) && liczba(wartosc.rozmiar);
}
function znalezione(wartosc: unknown): wartosc is ZnalezioneRepozytorium {
  return rekord(wartosc) && tekst(wartosc.sciezka) && tekst(wartosc.folder) && (wartosc.rodzaj === 'REPOZYTORIUM' || wartosc.rodzaj === 'WORKTREE')
    && ['zdalnyUrl', 'glownaGalaz', 'galaz', 'commitSha', 'ostatniCommit'].every((pole) => tekstLubNull(wartosc[pole]))
    && liczba(wartosc.zmiany) && liczba(wartosc.nieSledzone) && listaTekstow(wartosc.technologie) && listaTekstow(wartosc.dokumentacja);
}

function kontrola(wartosc: unknown): boolean { return rekord(wartosc) && tekst(wartosc.opis) && tekst(wartosc.wynik) && Object.hasOwn(wynikiKontroli, wartosc.wynik); }
function zadanieAgenta(wartosc: unknown): wartosc is ZadanieAgenta {
  return rekord(wartosc) && ['id', 'tytul', 'agent', 'rola'].every((pole) => tekst(wartosc[pole])) && tekst(wartosc.status) && Object.hasOwn(statusyZadania, wartosc.status)
    && tekst(wartosc.ryzyko) && ['R0', 'R1', 'R2', 'R3'].includes(wartosc.ryzyko) && tekstLubNull(wartosc.galaz)
    && ['zakres', 'zaleznosci', 'blokady', 'decyzje', 'nastepneKroki'].every((pole) => listaTekstow(wartosc[pole]))
    && [wartosc.kryteria, wartosc.testy].every((lista) => Array.isArray(lista) && lista.every(kontrola))
    && (wartosc.recenzja === null || (rekord(wartosc.recenzja) && tekst(wartosc.recenzja.recenzent) && tekst(wartosc.recenzja.wynik)))
    && (wartosc.pr === null || Number.isSafeInteger(wartosc.pr)) && typeof wartosc.czekaNaScalenie === 'boolean'
    && rekord(wartosc.ostatnieZdarzenie) && tekst(wartosc.ostatnieZdarzenie.zdarzenie) && Number.isFinite(Date.parse(String(wartosc.ostatnieZdarzenie.czas)));
}

async function zapytaj<T>(sciezka: string, cialo: unknown, limit: number, poprawna: (dane: Record<string, unknown>) => boolean): Promise<T | BladHuba> {
  const blad = (komunikat: string): BladHuba => ({ status: 'BLAD', komunikat });
  let odpowiedz: Response;
  let dane: unknown;
  try {
    odpowiedz = await fetch(`${adresLokalnegoHuba}${sciezka}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cialo),
      signal: AbortSignal.timeout(limit), credentials: 'omit', referrerPolicy: 'no-referrer',
    });
  } catch { return blad(brakHuba); }
  if (odpowiedz.status === 403) return blad('Lokalny Hub odrzucił adres aplikacji. Otwórz Centrum pod adresem http://127.0.0.1:5173.');
  try { dane = await odpowiedz.json(); } catch { return blad(zlaOdpowiedz); }
  if (rekord(dane) && dane.status === 'BLAD' && tekst(dane.komunikat)) return blad(dane.komunikat);
  return rekord(dane) && poprawna(dane) ? dane as T : blad(zlaOdpowiedz);
}

export const hubLokalny: HubLokalny & CzytnikZadanAgentow = {
  zapiszKopie: (kopia) => zapytaj('/kopie/zapisz', { kopia }, 30_000, (dane) => (dane.status === 'ZAPISANO' || dane.status === 'BEZ_ZMIAN') && opisKopii(dane.kopia) && tekst(dane.katalog)),
  listaKopii: () => zapytaj('/kopie/lista', {}, 8000, (dane) => dane.status === 'ODCZYTANO' && Array.isArray(dane.kopie) && dane.kopie.every(opisKopii) && tekst(dane.katalog)),
  odczytajKopie: (nazwa) => zapytaj('/kopie/odczyt', { nazwa }, 30_000, (dane) => dane.status === 'ODCZYTANO' && tekst(dane.tresc)),
  zadaniaAgentow: (sciezka) => zapytaj('/repozytorium/zadania', { sciezka }, 60_000, (dane) => dane.status === 'BRAK_REJESTRU'
    || (dane.status === 'ODCZYTANO' && tekst(dane.katalogGit) && Array.isArray(dane.zadania) && dane.zadania.every(zadanieAgenta) && listaTekstow(dane.uwagi) && Number.isFinite(Date.parse(String(dane.czas))))),
  skanuj: (katalogi) => zapytaj('/repozytoria/skan', { katalogi }, 120_000, (dane) => dane.status === 'ODCZYTANO' && Array.isArray(dane.repozytoria) && dane.repozytoria.every(znalezione) && listaTekstow(dane.ostrzezenia)),
};
