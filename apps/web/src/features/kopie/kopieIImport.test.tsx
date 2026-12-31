import { render, screen, waitFor, within } from '@testing-library/react';
import uzytkownik from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Aplikacja } from '../../app/Aplikacja';
import type { HubLokalny } from '../../domain/hubLokalny';
import type { ZnalezioneRepozytorium } from '../../domain/importProjektow';
import type { KopiaZapasowa } from '../../domain/kopieZapasowe';
import { utworzProjekt } from '../../domain/operacje';
import { utworzRepozytoriumIndexedDb } from '../../infrastructure/repozytoriumIndexedDb';

const zapisano = '2026-12-31T10:00:00.000Z';
function hubTestowy(repozytoria: ZnalezioneRepozytorium[] = []) {
  const kopie: { nazwa: string; kopia: KopiaZapasowa }[] = [];
  const stan = { awaria: false };
  const hub: HubLokalny = {
    zapiszKopie: vi.fn(async (kopia) => {
      if (stan.awaria) return { status: 'BLAD' as const, komunikat: 'Lokalny Hub nie odpowiada.' };
      kopie.unshift({ nazwa: `k${kopie.length}`, kopia: structuredClone(kopia) });
      return { status: 'ZAPISANO' as const, kopia: { nazwa: kopie[0].nazwa, zapisano, rozmiar: 2048 }, katalog: 'C:\\kopie' };
    }),
    listaKopii: async () => ({ status: 'ODCZYTANO', kopie: kopie.map(({ nazwa }) => ({ nazwa, zapisano, rozmiar: 2048 })), katalog: 'C:\\kopie' }),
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
});

describe('Import projektów z dysku', () => {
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
});
