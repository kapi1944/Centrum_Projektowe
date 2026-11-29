import { render, screen, within } from '@testing-library/react';
import osobaTestowa from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { Aplikacja } from '../../app/Aplikacja';
import { utworzRepozytoriumIndexedDb } from '../../infrastructure/repozytoriumIndexedDb';
import { utworzProjekt } from '../../domain/operacje';

const czas = new Date(Date.now() - 3 * 3_600_000).toISOString();
const kontekst = { czas, idZdarzenia: 'z1', zrodlo: { typ: 'USER' as const, nazwa: 'Użytkownik' } };
async function przygotuj(zRepozytorium = true) {
  const repo = utworzRepozytoriumIndexedDb(crypto.randomUUID());
  await repo.dodajProjekt(utworzProjekt('Aplikacja', 'p1', czas), kontekst);
  if (zRepozytorium) {
    await repo.wykonajOperacjeRepozytorium({ rodzaj: 'zapisz', oczekiwanaWersja: null, rekord: { id: 'repo1', projektIds: ['p1'], nazwa: 'Kod aplikacji', rodzaj: 'APLIKACJA', dostawca: 'GITHUB', adresZdalny: 'https://github.com/przyklad/app', domyslnaGalaz: 'main', weryfikacja: 'NIEZWERYFIKOWANE', utworzono: czas, zaktualizowano: czas, wersja: 1, notatka: 'PRYWATNA NOTATKA' } });
    await repo.wykonajOperacjeRepozytorium({ rodzaj: 'obserwuj', rekord: { id: 'm1', repoConnectionId: 'repo1', galaz: 'main', commitSha: 'abcdef1234567', zaobserwowano: czas, zrodlo: 'RECZNE', opisZrodla: 'Wpis ręczny', opis: 'Stan', ostrzezenia: [], dowodIds: [], weryfikacja: 'NIEZWERYFIKOWANE' } });
  }
  return repo;
}
const otworz = (repo: Awaited<ReturnType<typeof przygotuj>>) => render(<MemoryRouter initialEntries={['/projekty/p1']}><Aplikacja repozytorium={repo} /></MemoryRouter>);

describe('Sprawdź stan projektu na karcie projektu (P3)', () => {
  it('buduje raport lokalnie bez sieci i bez zmiany zapisanych danych', async () => {
    const repo = await przygotuj(); const osoba = osobaTestowa.setup();
    const siec = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Offline'));
    const przed = (await repo.eksportujKopie()).data;
    try {
      otworz(repo);
      await screen.findByRole('heading', { name: 'Sprawdź stan projektu' });
      expect(screen.queryByText('Repozytoria')).not.toBeInTheDocument();
      await osoba.click(screen.getByRole('button', { name: 'Sprawdź stan projektu' }));
      const sekcja = screen.getByRole('heading', { name: 'Sprawdź stan projektu' }).closest('section')!;
      expect(within(sekcja).getByText('Kod aplikacji')).toBeInTheDocument();
      expect(within(sekcja).getByText(/Gałąź main/)).toHaveTextContent(/abcdef12.*\(3 h temu\)/);
      expect(siec).not.toHaveBeenCalled();
      expect((await repo.eksportujKopie()).data).toEqual(przed);
    } finally { vi.restoreAllMocks(); }
  });
  it('kopiuje polecenie /audyt-repo bez notatek i pokazuje komunikat', async () => {
    const repo = await przygotuj(); const osoba = osobaTestowa.setup();
    const schowek = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    try {
      otworz(repo);
      await osoba.click(await screen.findByRole('button', { name: 'Sprawdź stan projektu' }));
      await osoba.click(screen.getByRole('button', { name: 'Kopiuj polecenie audytu: Kod aplikacji' }));
      const polecenie = schowek.mock.calls[0]![0];
      expect(polecenie.startsWith('/audyt-repo')).toBe(true);
      expect(polecenie).toContain('https://github.com/przyklad/app');
      expect(polecenie).not.toContain('PRYWATNA NOTATKA');
      expect(await screen.findByText('Skopiowano: polecenie audytu.')).toBeInTheDocument();
    } finally { vi.restoreAllMocks(); }
  });
  it('odczytuje GitHub dopiero po kliknięciu „Odśwież z GitHub” i pokazuje błąd sieci', async () => {
    const repo = await przygotuj(); const osoba = osobaTestowa.setup();
    const siec = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Offline'));
    try {
      otworz(repo);
      await osoba.click(await screen.findByRole('button', { name: 'Sprawdź stan projektu' }));
      expect(siec).not.toHaveBeenCalled();
      await osoba.click(screen.getByRole('button', { name: 'Odśwież z GitHub: Kod aplikacji' }));
      await screen.findByText(/Zakończono próbę odświeżenia/);
      expect(siec).toHaveBeenCalled();
      expect((await repo.pobierzRepozytoria()).migawkiRepozytoriow).toHaveLength(1);
    } finally { vi.restoreAllMocks(); }
  });
  it('bez repozytorium pokazuje braki zamiast zgadywać', async () => {
    const repo = await przygotuj(false); const osoba = osobaTestowa.setup();
    otworz(repo);
    await osoba.click(await screen.findByRole('button', { name: 'Sprawdź stan projektu' }));
    expect(screen.getAllByText('Brak powiązanych repozytoriów.').length).toBeGreaterThan(0);
    expect(screen.getByText('Brak następnego kroku.')).toBeInTheDocument();
  });
});
