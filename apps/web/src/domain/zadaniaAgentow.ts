import type { Projekt } from './modele';
import type { PolaczenieRepozytorium } from './kontekstRepozytorium';
import type { BladHuba } from './hubLokalny';

// Rejestr zadań agentów z repozytorium. Kształt odpowiedzi: packages/contracts; reguły: skrypty/zadania.mjs.
export const statusyZadania = { PLANOWANE: 'Planowane', W_TOKU: 'W toku', RECENZJA: 'W recenzji', ZABLOKOWANE: 'Zablokowane', ZAKONCZONE: 'Zakończone', ANULOWANE: 'Anulowane' } as const;
export const wynikiKontroli = { PASS: 'Zaliczone', FAIL: 'Błąd', BLOCKED: 'Zablokowane', NOT_TESTED: 'Niesprawdzone' } as const;
export interface KontrolaZadania { opis: string; wynik: keyof typeof wynikiKontroli }
export interface ZadanieAgenta {
  id: string; tytul: string; status: keyof typeof statusyZadania; ryzyko: 'R0' | 'R1' | 'R2' | 'R3'; agent: string; rola: string; galaz: string | null;
  zakres: string[]; zaleznosci: string[]; kryteria: KontrolaZadania[]; testy: KontrolaZadania[]; recenzja: { recenzent: string; wynik: string } | null;
  blokady: string[]; decyzje: string[]; nastepneKroki: string[]; pr: number | null; ostatnieZdarzenie: { czas: string; zdarzenie: string }; czekaNaScalenie: boolean;
}
export type OdczytZadan = { status: 'ODCZYTANO'; katalogGit: string; zadania: ZadanieAgenta[]; uwagi: string[]; czas: string } | { status: 'BRAK_REJESTRU' } | BladHuba;
export interface CzytnikZadanAgentow { zadaniaAgentow(sciezka: string): Promise<OdczytZadan> }

/** Zadanie trwa i zajmuje pliki, dopóki jego wyniku nie ma na main. */
export function czyAktywne(zadanie: Pick<ZadanieAgenta, 'status' | 'czekaNaScalenie'>): boolean {
  return ['W_TOKU', 'RECENZJA', 'ZABLOKOWANE'].includes(zadanie.status) || zadanie.czekaNaScalenie;
}

export interface MiejsceZadan { sciezka: string; adres?: string; nazwa: string; projekty: { id: string; nazwa: string }[] }
/** Lokalne kopie repozytoriów projektów spoza archiwum; ta sama ścieżka jest czytana raz. */
export function miejscaZadan(projekty: Projekt[], repozytoria: PolaczenieRepozytorium[]): MiejsceZadan[] {
  const miejsca = new Map<string, MiejsceZadan>();
  for (const repo of repozytoria) {
    const sciezka = repo.sciezkaLokalna?.trim();
    const powiazane = projekty.filter((projekt) => repo.projektIds.includes(projekt.id) && !projekt.zarchiwizowano).map(({ id, nazwa }) => ({ id, nazwa }));
    if (!sciezka || !powiazane.length) continue;
    // Windows nie rozróżnia wielkości liter ani kierunku ukośników w ścieżkach.
    const klucz = sciezka.replace(/[\\/]+/g, '/').replace(/\/$/, '').toLowerCase();
    const znane = miejsca.get(klucz);
    if (znane) znane.projekty.push(...powiazane.filter((projekt) => !znane.projekty.some((inny) => inny.id === projekt.id)));
    else miejsca.set(klucz, { sciezka, nazwa: repo.nazwa, projekty: powiazane, ...(repo.adresZdalny ? { adres: repo.adresZdalny } : {}) });
  }
  return [...miejsca.values()].sort((lewe, prawe) => lewe.nazwa.localeCompare(prawe.nazwa, 'pl'));
}

type RejestrOdczytany = Extract<OdczytZadan, { status: 'ODCZYTANO' }>;
/** Kilka worktree tego samego repozytorium zwraca ten sam rejestr; zostaje jeden, z projektami ze wszystkich miejsc. */
export function polaczOdczyty(pary: { miejsce: MiejsceZadan; odczyt: OdczytZadan }[]): { miejsce: MiejsceZadan; odczyt: RejestrOdczytany }[] {
  const rejestry = new Map<string, { miejsce: MiejsceZadan; odczyt: RejestrOdczytany }>();
  for (const { miejsce, odczyt } of pary) {
    if (odczyt.status !== 'ODCZYTANO') continue;
    const znany = rejestry.get(odczyt.katalogGit);
    if (!znany) { rejestry.set(odczyt.katalogGit, { miejsce, odczyt }); continue; }
    const adres = znany.miejsce.adres ?? miejsce.adres;
    const nowe = miejsce.projekty.filter((projekt) => !znany.miejsce.projekty.some((inny) => inny.id === projekt.id));
    znany.miejsce = { ...znany.miejsce, projekty: [...znany.miejsce.projekty, ...nowe], ...(adres ? { adres } : {}) };
  }
  return [...rejestry.values()];
}
