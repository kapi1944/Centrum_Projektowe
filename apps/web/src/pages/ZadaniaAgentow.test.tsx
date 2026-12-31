import { render, screen, waitFor, within } from '@testing-library/react';
import uzytkownik from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { Aplikacja } from '../app/Aplikacja';
import type { PolaczenieRepozytorium } from '../domain/kontekstRepozytorium';
import { utworzProjekt } from '../domain/operacje';
import { miejscaZadan, type OdczytZadan, type ZadanieAgenta } from '../domain/zadaniaAgentow';
import { utworzRepozytoriumIndexedDb } from '../infrastructure/repozytoriumIndexedDb';

const czas = '2026-12-31T10:00:00.000Z';
const zadanie = (id: string, zmiana: Partial<ZadanieAgenta> = {}): ZadanieAgenta => ({ id, tytul: `Zadanie ${id}`, status: 'W_TOKU', ryzyko: 'R2', agent: 'codex', rola: 'wykonawca', galaz: `codex/${id}-x`, zakres: ['src/**'], zaleznosci: [],
  kryteria: [{ opis: 'Pierwsze', wynik: 'PASS' }, { opis: 'Drugie', wynik: 'FAIL' }], testy: [], recenzja: null, blokady: [], decyzje: [], nastepneKroki: [], pr: null, ostatnieZdarzenie: { czas, zdarzenie: 'Start' }, czekaNaScalenie: false, ...zmiana });
const polaczenie = (id: string, sciezkaLokalna?: string, projektIds = ['p1']): PolaczenieRepozytorium => ({ id, projektIds, nazwa: `Repo ${id}`, rodzaj: 'APLIKACJA', dostawca: 'GITHUB', adresZdalny: `https://github.com/kapi/${id}`,
  weryfikacja: 'NIEZWERYFIKOWANE', utworzono: czas, zaktualizowano: czas, notatka: '', wersja: 1, ...(sciezkaLokalna ? { sciezkaLokalna } : {}) });

async function otworz(repozytoria: PolaczenieRepozytorium[], odpowiedzi: Record<string, OdczytZadan>) {
  const repozytorium = utworzRepozytoriumIndexedDb(crypto.randomUUID());
  await repozytorium.dodajProjekt(utworzProjekt('Centrum', 'p1', czas), { idZdarzenia: 'z1', czas, zrodlo: { typ: 'USER', nazwa: 'Test' } });
  for (const rekord of repozytoria) await repozytorium.wykonajOperacjeRepozytorium({ rodzaj: 'zapisz', oczekiwanaWersja: null, rekord });
  const przed = (await repozytorium.eksportujKopie()).data;
  const zadaniaAgentow = vi.fn(async (sciezka: string) => odpowiedzi[sciezka]);
  render(<MemoryRouter initialEntries={['/agenci']}><Aplikacja repozytorium={repozytorium} czytnikZadan={{ zadaniaAgentow }} /></MemoryRouter>);
  await screen.findByRole('heading', { name: 'Zadania agentów', level: 1 });
  return { repozytorium, przed, zadaniaAgentow, osoba: uzytkownik.setup() };
}

it('pokazuje aktywne zadania z postępem, blokadą, decyzją i PR, a zakończone dopiero na żądanie', async () => {
  const { repozytorium, przed, zadaniaAgentow, osoba } = await otworz([polaczenie('r1', 'C:\\r1')], { 'C:\\r1': { status: 'ODCZYTANO', katalogGit: 'c:\\r\\.git', czas, uwagi: [], zadania: [
    zadanie('CP-01', { status: 'ZABLOKOWANE', blokady: ['Brak dostępu'], decyzje: ['Który wariant?'], pr: 12, testy: [{ opis: 'Lint', wynik: 'PASS' }], recenzja: { recenzent: 'claude-code', wynik: 'UWAGI' } }),
    zadanie('CP-02', { status: 'ZAKONCZONE', czekaNaScalenie: true }), zadanie('CP-03', { status: 'ZAKONCZONE' })] } });
  const karta = await screen.findByRole('article', { name: 'Zadanie CP-01' });
  expect(within(karta).getByRole('progressbar', { name: /Kryteria odbioru: 1 z 2/ })).toHaveAttribute('value', '1');
  for (const tresc of ['Błąd: Drugie', 'Blokada: Brak dostępu', 'Do decyzji: Który wariant?', 'Recenzja: uwagi (claude-code)', 'codex, wykonawca', 'Zaliczone: Lint']) expect(within(karta).getAllByText(tresc, { exact: false }).length).toBeGreaterThan(0);
  expect(within(karta).getByRole('link', { name: 'PR 12' })).toHaveAttribute('href', 'https://github.com/kapi/r1/pull/12');
  expect(within(screen.getByRole('article', { name: 'Zadanie CP-02' })).getByText('Czeka na scalenie')).toBeVisible();
  expect(screen.queryByRole('article', { name: 'Zadanie CP-03' })).not.toBeInTheDocument();
  await osoba.click(screen.getByRole('checkbox', { name: /Pokaż też planowane/ }));
  // Scalone zadanie niczego już nie rezerwuje.
  expect(within(screen.getByRole('article', { name: 'Zadanie CP-03' })).getByText('Zakres zadania')).toBeInTheDocument();
  expect(within(screen.getByRole('article', { name: 'Zadanie CP-02' })).getByText('Zajęte pliki')).toBeInTheDocument();
  await osoba.click(screen.getByRole('button', { name: 'Odśwież' }));
  await waitFor(() => expect(zadaniaAgentow).toHaveBeenCalledTimes(2));
  expect((await repozytorium.eksportujKopie()).data).toEqual(przed);
});

it('oddziela błąd, brak rejestru i uwagi jednego repozytorium od pozostałych', async () => {
  await otworz([polaczenie('r1', 'C:\\r1'), polaczenie('r2', 'C:\\r2'), polaczenie('r3', 'C:\\r3')], {
    'C:\\r1': { status: 'BLAD', komunikat: 'Folder nie istnieje.' }, 'C:\\r2': { status: 'BRAK_REJESTRU' }, 'C:\\r3': { status: 'ODCZYTANO', katalogGit: 'c:\\r\\.git', czas, zadania: [], uwagi: ['Kolizja rezerwacji CP-01 i CP-02'] } });
  expect(await screen.findByText('Repo r1: Folder nie istnieje.')).toHaveAttribute('role', 'alert');
  expect(screen.getByText(/Bez rejestru zadań.*Repo r2/)).toBeInTheDocument();
  expect(within(screen.getByRole('region', { name: 'Zadania: Repo r3' })).getByText('Kolizja rezerwacji CP-01 i CP-02')).toBeInTheDocument();
});

it('liczy raz zadania repozytorium zapisanego jako kilka worktree', async () => {
  const rejestr: OdczytZadan = { status: 'ODCZYTANO', katalogGit: 'c:\\r\\.git', czas, uwagi: [], zadania: [zadanie('CP-01', { blokady: ['Brak dostępu'] })] };
  await otworz([polaczenie('r1', 'C:\\r1'), polaczenie('r2', 'C:\\r2')], { 'C:\\r1': rejestr, 'C:\\r2': rejestr });
  expect(await screen.findAllByRole('article', { name: 'Zadanie CP-01' })).toHaveLength(1);
});

it('pokazuje gotowe repozytorium, gdy inne jeszcze się czyta', async () => {
  const repozytorium = utworzRepozytoriumIndexedDb(crypto.randomUUID());
  await repozytorium.dodajProjekt(utworzProjekt('Centrum', 'p1', czas), { idZdarzenia: 'z1', czas, zrodlo: { typ: 'USER', nazwa: 'Test' } });
  for (const rekord of [polaczenie('r1', 'C:\\r1'), polaczenie('r2', 'C:\\r2')]) await repozytorium.wykonajOperacjeRepozytorium({ rodzaj: 'zapisz', oczekiwanaWersja: null, rekord });
  const zadaniaAgentow = (sciezka: string): Promise<OdczytZadan> => sciezka === 'C:\\r1' ? new Promise(() => {}) : Promise.resolve({ status: 'ODCZYTANO', katalogGit: 'c:\\r2\\.git', czas, uwagi: [], zadania: [zadanie('CP-01')] });
  render(<MemoryRouter initialEntries={['/agenci']}><Aplikacja repozytorium={repozytorium} czytnikZadan={{ zadaniaAgentow }} /></MemoryRouter>);
  expect(await screen.findByRole('article', { name: 'Zadanie CP-01' })).toBeInTheDocument();
  expect(screen.getByText('Odczytywanie zadań z repozytoriów…')).toBeInTheDocument();
});

it('bez lokalnych repozytoriów prowadzi do importu', async () => {
  const { zadaniaAgentow } = await otworz([polaczenie('r1')], {});
  expect(screen.getByRole('link', { name: 'Importuj projekty z dysku' })).toHaveAttribute('href', '/projekty/import');
  expect(zadaniaAgentow).not.toHaveBeenCalled();
});

it('czyta tę samą ścieżkę raz i pomija projekty archiwalne', () => {
  const projekty = [utworzProjekt('A', 'p1', czas), utworzProjekt('B', 'p2', czas), { ...utworzProjekt('C', 'p3', czas), zarchiwizowano: czas }];
  const miejsca = miejscaZadan(projekty, [polaczenie('r1', 'C:\\Repo\\X'), polaczenie('r2', 'c:/repo/x/', ['p1', 'p2']), polaczenie('r3', 'C:\\Inne', ['p3'])]);
  expect(miejsca).toHaveLength(1);
  expect(miejsca[0].projekty.map((projekt) => projekt.nazwa)).toEqual(['A', 'B']);
});
