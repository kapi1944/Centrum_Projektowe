import { render, screen, waitFor, within } from '@testing-library/react';
import uzytkownik from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Aplikacja } from '../../app/Aplikacja';
import type { HubLokalny } from '../../domain/hubLokalny';
import { polaczenieZKandydata, przygotujKandydatow, type ZnalezioneRepozytorium } from '../../domain/importProjektow';
import { sprawdzBrakSekretow, sprawdzPolaProjektuPrzedZapisem } from '../../domain/kontekstRepozytorium';
import type { KopiaZapasowa } from '../../domain/kopieZapasowe';
import { utworzProjekt } from '../../domain/operacje';
import { utworzRepozytoriumIndexedDb } from '../../infrastructure/repozytoriumIndexedDb';

const zapisano = '2026-12-31T10:00:00.000Z';
function hubTestowy(repozytoria: ZnalezioneRepozytorium[] = []) {
  const kopie: { nazwa: string; kopia: KopiaZapasowa }[] = [];
  const stan = { awaria: false, awariaListy: false };
  const hub: HubLokalny = {
    zapiszKopie: vi.fn(async (kopia) => {
      if (stan.awaria) return { status: 'BLAD' as const, komunikat: 'Lokalny Hub nie odpowiada.' };
      kopie.unshift({ nazwa: `k${kopie.length}`, kopia: structuredClone(kopia) });
      return { status: 'ZAPISANO' as const, kopia: { nazwa: kopie[0].nazwa, zapisano, rozmiar: 2048 }, katalog: 'C:\\kopie' };
    }),
    listaKopii: async () => stan.awariaListy ? { status: 'BLAD', komunikat: 'Lokalny Hub nie odpowiada.' } : ({ status: 'ODCZYTANO', kopie: kopie.map(({ nazwa }) => ({ nazwa, zapisano, rozmiar: 2048 })), katalog: 'C:\\kopie' }),
    odczytajKopie: async (nazwa) => ({ status: 'ODCZYTANO', tresc: JSON.stringify(kopie.find((kopia) => kopia.nazwa === nazwa)!.kopia) }),
    skanuj: vi.fn(async () => ({ status: 'ODCZYTANO' as const, repozytoria, ostrzezenia: [] })),
  };
  return { hub, kopie, stan };
}
const projekt = (nazwa: string, id: string) => [utworzProjekt(nazwa, id, zapisano), { idZdarzenia: `z-${id}`, czas: zapisano, zrodlo: { typ: 'USER' as const, nazwa: 'Test' } }] as const;
beforeEach(() => localStorage.clear());

describe('Kopie automatyczne', () => {
  it('nie zapisuje pustej bazy, a po dodaniu projektu zapisuje pełny eksport', async () => {
    const osoba = uzytkownik.setup();
    const { hub, kopie } = hubTestowy();
    render(<MemoryRouter initialEntries={['/projekty']}><Aplikacja repozytorium={utworzRepozytoriumIndexedDb(crypto.randomUUID())} hub={hub} /></MemoryRouter>);
    await osoba.type(await screen.findByLabelText('Nazwa projektu'), 'Chroniony');
    await osoba.click(screen.getByRole('button', { name: 'Dodaj projekt' }));
    await screen.findByText('Kopia aktualna', {}, { timeout: 8000 });
    expect(kopie[0].kopia.data.projekty.map((rekord) => rekord.nazwa)).toEqual(['Chroniony']);
    expect(kopie.every(({ kopia }) => kopia.data.projekty.length > 0)).toBe(true);
  }, 15_000);

  it('przed zastąpieniem danych zapisuje ich kopię, a po awarii Huba niczego nie zastępuje bez osobnej zgody', async () => {
    const osoba = uzytkownik.setup();
    const repozytorium = utworzRepozytoriumIndexedDb(crypto.randomUUID());
    await repozytorium.dodajProjekt(...projekt('Stary', 'p1'));
    const { hub, kopie, stan } = hubTestowy();
    kopie.push({ nazwa: 'dawna', kopia: await repozytorium.eksportujKopie() });
    await repozytorium.dodajProjekt(...projekt('Nowy', 'p2'));
    stan.awaria = true;
    render(<MemoryRouter initialEntries={['/dane']}><Aplikacja repozytorium={repozytorium} hub={hub} /></MemoryRouter>);
    await osoba.click(await screen.findByText('Przywróć z kopii automatycznej (1)'));
    await osoba.click(screen.getByRole('button', { name: /Sprawdź kopię z/ }));
    await osoba.selectOptions(await screen.findByLabelText('Sposób odtworzenia'), 'zastap');
    await osoba.click(screen.getByRole('checkbox', { name: /Potwierdzam usunięcie/ }));
    await osoba.click(screen.getByRole('button', { name: 'Odtwórz z kopii' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('nic nie zastąpiono');
    expect(await repozytorium.pobierzProjekty()).toHaveLength(2);
    expect(screen.getByRole('checkbox', { name: /Zastąp mimo braku kopii/ })).not.toBeChecked();
    stan.awaria = false;
    await osoba.click(screen.getByRole('button', { name: 'Odtwórz z kopii' }));
    await screen.findByText('Odtworzono dane z kopii zapasowej.');
    expect((await repozytorium.pobierzProjekty()).map((rekord) => rekord.nazwa)).toEqual(['Stary']);
    expect(kopie[0].kopia.data.projekty).toHaveLength(2);
  }, 15_000);

  it('przy pustej bazie zgłasza niedostępną listę kopii, a po jej odczycie proponuje przywrócenie', async () => {
    const osoba = uzytkownik.setup();
    const zrodlo = utworzRepozytoriumIndexedDb(crypto.randomUUID());
    await zrodlo.dodajProjekt(...projekt('Utracony', 'p1'));
    const { hub, kopie, stan } = hubTestowy();
    kopie.push({ nazwa: 'dawna', kopia: await zrodlo.eksportujKopie() });
    stan.awariaListy = true;
    render(<MemoryRouter initialEntries={['/dane']}><Aplikacja repozytorium={utworzRepozytoriumIndexedDb(crypto.randomUUID())} hub={hub} /></MemoryRouter>);
    expect(await screen.findByRole('alert')).toHaveTextContent('nie wiadomo, czy są na dysku');
    stan.awariaListy = false;
    await osoba.click(screen.getByRole('button', { name: 'Spróbuj ponownie' }));
    expect(await screen.findByText(/Aplikacja nie ma danych, ale na dysku są kopie/, {}, { timeout: 8000 })).toBeInTheDocument();
    expect(hub.zapiszKopie).not.toHaveBeenCalled();
  }, 15_000);

  it('gdy treść wygląda jak sekret, pokazuje brak kopii i wskazuje rekord bez powtarzania treści', async () => {
    const { hub } = hubTestowy();
    const repozytorium = utworzRepozytoriumIndexedDb(crypto.randomUUID());
    await repozytorium.dodajProjekt(...projekt('token: ustalic-format', 'p-podejrzany'));
    render(<MemoryRouter initialEntries={['/dane']}><Aplikacja repozytorium={repozytorium} hub={hub} /></MemoryRouter>);
    const komunikat = await screen.findByText(/Miejsce: .*rekord p-podejrzany/, {}, { timeout: 8000 });
    expect(komunikat).not.toHaveTextContent('ustalic-format');
    expect(screen.getByText('Brak aktualnej kopii')).toBeInTheDocument();
  }, 15_000);
});

describe('Tekst podobny do sekretu', () => {
  it('nie zapisuje wpisu ani projektu, wyjaśnia powód i zostawia treść do poprawy', async () => {
    const osoba = uzytkownik.setup();
    const repozytorium = utworzRepozytoriumIndexedDb(crypto.randomUUID());
    const ekran = render(<MemoryRouter initialEntries={['/inbox']}><Aplikacja repozytorium={repozytorium} /></MemoryRouter>);
    const pole = await screen.findByRole('textbox');
    await osoba.type(pole, 'token: ustalic format');
    await osoba.click(screen.getByRole('button', { name: /Zapisz/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('wstrzymałaby wszystkie kopie');
    expect(pole).toHaveValue('token: ustalic format');
    expect(await repozytorium.pobierzWpisy()).toEqual([]);
    ekran.unmount();
    render(<MemoryRouter initialEntries={['/projekty']}><Aplikacja repozytorium={repozytorium} /></MemoryRouter>);
    await osoba.type(await screen.findByLabelText('Nazwa projektu'), 'hasło: x');
    await osoba.click(screen.getByRole('button', { name: 'Dodaj projekt' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('wstrzymałaby wszystkie kopie');
    expect(await repozytorium.pobierzProjekty()).toEqual([]);
  });

  it('zatrzymuje pole projektu, które stałoby się podejrzane dopiero w opisie następnej zmiany', () => {
    for (const nastepnyKrok of ['Ustalić hasło:', 'Dodać autoryzację Bearer', 'Bearer ']) expect(() => sprawdzPolaProjektuPrzedZapisem({ nazwa: 'Projekt', nastepnyKrok })).toThrow('wstrzymałaby wszystkie kopie');
    expect(() => sprawdzPolaProjektuPrzedZapisem({ nazwa: 'Projekt', nastepnyKrok: 'Ustalić hasło administratora', status: 'ACTIVE' })).not.toThrow();
  });
});

describe('Import projektów z dysku', () => {
  it('przy wcześniejszym podejrzanym rekordzie nie zostawia pustego projektu', async () => {
    const osoba = uzytkownik.setup();
    const repozytorium = utworzRepozytoriumIndexedDb(crypto.randomUUID());
    await repozytorium.dodajProjekt(...projekt('token: dawny', 'p1'));
    const { hub } = hubTestowy([repo('Ogarniacz')]);
    render(<MemoryRouter initialEntries={['/projekty/import']}><Aplikacja repozytorium={repozytorium} hub={hub} /></MemoryRouter>);
    await osoba.click(await screen.findByRole('button', { name: 'Skanuj foldery' }));
    await osoba.click(await screen.findByRole('checkbox', { name: 'Ogarniacz' }));
    await osoba.selectOptions(screen.getByLabelText('Status projektu'), 'ACTIVE');
    await osoba.click(screen.getByRole('button', { name: 'Importuj zaznaczone (1)' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('rekord p1');
    expect(await repozytorium.pobierzProjekty()).toHaveLength(1);
  });

  const repo = (nazwa: string, zmiany: Partial<ZnalezioneRepozytorium> = {}): ZnalezioneRepozytorium => ({
    sciezka: `C:\\GitHub\\${nazwa}`, folder: nazwa, rodzaj: 'REPOZYTORIUM', zdalnyUrl: `https://github.com/kapi/${nazwa}.git`, glownaGalaz: 'main', galaz: 'main',
    commitSha: 'b'.repeat(40), ostatniCommit: zapisano, zmiany: 2, nieSledzone: 1, technologie: ['Python'], dokumentacja: ['README.md'], ...zmiany,
  });

  it('wymaga wybranego statusu, zapisuje projekt z repozytorium i nie proponuje go drugi raz', async () => {
    const osoba = uzytkownik.setup();
    const repozytorium = utworzRepozytoriumIndexedDb(crypto.randomUUID());
    await repozytorium.dodajProjekt(...projekt('Istniejący', 'p1'));
    const { hub } = hubTestowy([repo('Ogarniacz'), repo('Istniejący'), repo('Pominięty')]);
    render(<MemoryRouter initialEntries={['/projekty/import']}><Aplikacja repozytorium={repozytorium} hub={hub} /></MemoryRouter>);
    await osoba.click(await screen.findByRole('button', { name: 'Skanuj foldery' }));
    expect(hub.skanuj).toHaveBeenCalledWith(['C:\\GitHub\\Projects']);
    await osoba.click(await screen.findByRole('checkbox', { name: 'Ogarniacz' }));
    await osoba.click(screen.getByRole('checkbox', { name: 'Istniejący' }));
    expect(screen.getByRole('button', { name: 'Importuj zaznaczone (2)' })).toBeDisabled();
    expect(screen.getByText('Wybierz status i nazwę: Ogarniacz.')).toBeInTheDocument();
    await osoba.selectOptions(screen.getByLabelText('Status projektu'), 'ACTIVE');
    await osoba.click(screen.getByRole('button', { name: 'Importuj zaznaczone (2)' }));
    await screen.findByText(/Zaimportowano: 2/);
    const projekty = await repozytorium.pobierzProjekty();
    expect(projekty.map((rekord) => [rekord.nazwa, rekord.status, rekord.opis])).toEqual(expect.arrayContaining([['Ogarniacz', 'ACTIVE', '']]));
    expect(projekty).toHaveLength(2);
    const { polaczeniaRepozytoriow } = await repozytorium.pobierzRepozytoria();
    expect(polaczeniaRepozytoriow.find((rekord) => rekord.nazwa === 'Istniejący')?.projektIds).toEqual(['p1']);
    await waitFor(() => expect(screen.getAllByText('Już w Centrum')).toHaveLength(2));
    const lista = screen.getByRole('region', { name: 'Podgląd importu' });
    expect(within(lista).getAllByRole('checkbox')).toHaveLength(1);
  });

  it('odróżnia zwykłe nazwy z „sk-” w środku od kluczy', () => {
    for (const nazwa of ['task-management-platform', 'risk-assessment-dashboard', 'gdańsk-przewodnik-po-miescie', 'gdańsk-przewodnik-po-miescie'.normalize('NFD'), 'https://github.com/kapi/desk-reservation-system', 'helpdesk-ticket-system-v2-2026', 'Desk-Reservation-System-API', 'C:\\GitHub\\risk-assessment-dashboard', '{"nazwa":"task-management-platform"}', 'ask-the-community-forum', JSON.stringify(['ask-the-community-forum']), '(ask-the-community-forum)', JSON.stringify({ opis: 'Gotowe 80%', krok: 'task-management-platform' }), '`task-management-platform`', '[ask-the-community-forum](docs/ask-the-community-forum.md)', './task-management-platform', '/task-management-platform?', '/ask-the-community-forum', 'Czy usunąć ./task-management-platform?', 'gda%25C5%2584sk-przewodnik-po-miescie', 'gdan%CC%81sk-przewodnik-po-miescie']) expect(() => sprawdzBrakSekretow(nazwa)).not.toThrow();
    for (const klucz of ['sk-' + 'a1'.repeat(12), 'Klucz: sk-proj-' + 'b2'.repeat(12), '(sk-ant-' + 'c3'.repeat(12) + ')', 'OPENAI=sk-' + 'd4'.repeat(12), 'KLUCZ_sk-' + 'e5'.repeat(12), 'SK-' + 'F6'.repeat(12),
      '{"log":"start\\nsk-' + 'a7'.repeat(12), 'x\\u0020sk-' + 'b8'.repeat(12), 'https://example.com/?q=klucz%20sk-' + 'c9'.repeat(12),
      'start: \x1b[32msk-proj-' + 'd1'.repeat(12) + '\x1b[0m', JSON.stringify({ log: '\x1b[1;31msk-ant-api03-' + 'e2'.repeat(12) }), 'x\\x20sk-' + 'f3'.repeat(12), 'kluczsk-' + 'QbugxgKDLY'.repeat(2), '\x1b[32msk-' + 'abcdef'.repeat(8)]) expect(() => sprawdzBrakSekretow(klucz)).toThrow('możliwy sekret');
    // Ten sam klucz z samych słów: separator zapisany tekstem nie może go ukryć.
    for (const przed of [' ', '\\n', '\\t', '\\x0a', '\\u000a', '\\u200b', '%20', '%0A', '%250A', '%C2%A0', '%E2%80%8B', '\x1b[32m', '\x1b[m', '\\u001b[0m', '\x1b(B', 'task-', '⚠️', '%E2%9A%A0%EF%B8%8F', '%5Cn', '%255Cn', '%5Cu000a', '\\ufeff', '\u3164', '\ufeff', '\x1bc', '&nbsp;', '=0A', ' -p', ' --p', ' /p', '"-p', '"/p', '["/p', '`n', '`t', '\x1b[A', '\\u001b[A', '\\x1b[A', '%1B%5BA', '%20/p', 'ℹ', '%E2%84%B9']) expect(() => sprawdzBrakSekretow('log' + przed + 'sk-przykladowa-nazwa-klucza')).toThrow('możliwy sekret');
    // Koszt rośnie liniowo: przy kwadratowym ten tekst przekroczyłby limit czasu testu.
    expect(() => sprawdzBrakSekretow('task-'.repeat(200_000))).not.toThrow();
    // Cały rekord z importu: adres ma polskie litery zakodowane jako %C5%84.
    const rekordy = przygotujKandydatow([repo('gdańsk-przewodnik-po-miescie'), repo('ask-the-community-forum')], { projekty: [], polaczeniaRepozytoriow: [] })
      .map((kandydat) => polaczenieZKandydata(kandydat, 'p', 'r', zapisano));
    expect(rekordy.map((rekord) => rekord.adresZdalny).join()).toContain('%C5%84sk-');
    for (const rekord of rekordy) expect(() => sprawdzBrakSekretow([rekord, JSON.stringify(rekord)])).not.toThrow();
  });

  it('nie tworzy projektu dla repozytorium dodanego w innej karcie ani dla nazwy podobnej do sekretu', async () => {
    const osoba = uzytkownik.setup();
    const repozytorium = utworzRepozytoriumIndexedDb(crypto.randomUUID());
    const { hub } = hubTestowy([repo('Ogarniacz'), repo('sk-przykladowa-nazwa-klucza')]);
    render(<MemoryRouter initialEntries={['/projekty/import']}><Aplikacja repozytorium={repozytorium} hub={hub} /></MemoryRouter>);
    await osoba.click(await screen.findByRole('button', { name: 'Skanuj foldery' }));
    await osoba.click(await screen.findByRole('button', { name: 'Zaznacz wszystkie nowe' }));
    await osoba.selectOptions(screen.getByLabelText(/Status zaznaczonych/), 'ACTIVE');
    // Druga karta kończy import tego samego repozytorium.
    await repozytorium.dodajProjekt(...projekt('Ogarniacz', 'p1'));
    const [kandydat] = przygotujKandydatow([repo('Ogarniacz')], { projekty: [], polaczeniaRepozytoriow: [] });
    await repozytorium.wykonajOperacjeRepozytorium({ rodzaj: 'zapisz', oczekiwanaWersja: null, rekord: polaczenieZKandydata(kandydat, 'p1', 'r1', zapisano) });
    await osoba.click(screen.getByRole('button', { name: 'Importuj zaznaczone (2)' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('sk-przykladowa-nazwa-klucza: nazwa, adres lub ścieżka wygląda jak sekret');
    expect((await repozytorium.pobierzProjekty()).map((rekord) => rekord.id)).toEqual(['p1']);
  });
});
