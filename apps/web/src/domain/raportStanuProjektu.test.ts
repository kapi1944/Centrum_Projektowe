import { describe, expect, it } from 'vitest';
import { pusteDaneKopii } from './kopieZapasowe';
import { utworzProjekt } from './operacje';
import { wyliczStanProjektu } from './stanProjektu';
import { polecenieAudytuRepozytorium, raportJakoMarkdown, zbudujRaportStanuProjektu } from './raportStanuProjektu';
import type { MigawkaRepozytorium, PolaczenieRepozytorium } from './kontekstRepozytorium';

const czas = '2026-10-11T10:00:00.000Z';
const repo: PolaczenieRepozytorium = { id: 'r1', projektIds: ['p1'], nazwa: 'Kod', rodzaj: 'APLIKACJA', dostawca: 'GITHUB', adresZdalny: 'https://github.com/a/b',
  domyslnaGalaz: 'main', weryfikacja: 'NIEZWERYFIKOWANE', utworzono: czas, zaktualizowano: czas, notatka: 'TAJNA NOTATKA', wersja: 1 };
const migawka = (zaobserwowano: string): MigawkaRepozytorium => ({ id: 'm1', repoConnectionId: 'r1', galaz: 'main', commitSha: 'abcdef1234567', zaobserwowano,
  zrodlo: 'RECZNE', opisZrodla: 'Wpis ręczny', opis: 'Stan', ostrzezenia: [], dowodIds: [], weryfikacja: 'NIEZWERYFIKOWANE' });
function przygotuj(z: { repo?: boolean; migawka?: string } = {}) {
  const dane = pusteDaneKopii();
  dane.projekty = [utworzProjekt('Aplikacja', 'p1', czas)];
  if (z.repo) dane.polaczeniaRepozytoriow = [repo];
  if (z.migawka) dane.migawkiRepozytoriow = [migawka(z.migawka)];
  return dane;
}
const raport = (dane: ReturnType<typeof przygotuj>, teraz: string) => zbudujRaportStanuProjektu(dane, dane.projekty[0], wyliczStanProjektu(dane, dane.projekty[0]), teraz);

describe('Raport stanu projektu (P3)', () => {
  it('zgłasza braki zamiast zgadywać, gdy projekt nie ma repozytorium ani kroku', () => {
    const wynik = raport(przygotuj(), '2026-10-11T12:00:00.000Z');
    expect(wynik.repozytoria).toEqual([]);
    expect(wynik.braki).toEqual(expect.arrayContaining(['Brak powiązanych repozytoriów.', 'Brak następnego kroku.']));
  });
  it('oznacza obserwację starszą niż doba jako nieaktualną i podaje wiek', () => {
    const swieza = raport(przygotuj({ repo: true, migawka: czas }), '2026-10-11T13:00:00.000Z').repozytoria[0];
    expect(swieza).toMatchObject({ nieaktualne: false, wiekGodzin: 3, commitSha: 'abcdef1234567' });
    const stara = raport(przygotuj({ repo: true, migawka: czas }), '2026-10-13T10:00:00.000Z').repozytoria[0];
    expect(stara).toMatchObject({ nieaktualne: true, wiekGodzin: 48 });
    expect(raportJakoMarkdown(raport(przygotuj({ repo: true, migawka: czas }), '2026-10-13T10:00:00.000Z'))).toContain('NIEAKTUALNE');
  });
  it('repozytorium bez obserwacji jest nieaktualne i trafia do braków', () => {
    const wynik = raport(przygotuj({ repo: true }), '2026-10-11T12:00:00.000Z');
    expect(wynik.repozytoria[0]).toMatchObject({ nieaktualne: true });
    expect(wynik.braki).toContain('Brak obserwacji repozytorium „Kod”.');
  });
  it('pomija repozytoria innych projektów', () => {
    const dane = przygotuj({ repo: true, migawka: czas });
    dane.polaczeniaRepozytoriow = [{ ...repo, projektIds: ['inny'] }];
    expect(raport(dane, czas).repozytoria).toEqual([]);
  });
  it('polecenie dla agenta zawiera dane techniczne, a nie notatkę ani treść wpisów', () => {
    const wynik = raport(przygotuj({ repo: true, migawka: czas }), '2026-10-11T12:00:00.000Z');
    const polecenie = polecenieAudytuRepozytorium(wynik);
    expect(polecenie.startsWith('/audyt-repo')).toBe(true);
    expect(polecenie).toContain('https://github.com/a/b');
    expect(polecenie).toContain('abcdef1234567');
    expect(polecenie).not.toContain('TAJNA NOTATKA');
    expect(polecenieAudytuRepozytorium(raport(przygotuj(), czas))).toContain('nie ma zapisanego repozytorium');
  });
  it('nie zmienia danych wejściowych', () => {
    const dane = przygotuj({ repo: true, migawka: czas });
    const przed = JSON.stringify(dane);
    raport(dane, '2026-10-12T10:00:00.000Z');
    expect(JSON.stringify(dane)).toBe(przed);
  });
});
