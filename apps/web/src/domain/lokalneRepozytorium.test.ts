import { describe, expect, it } from 'vitest';
import { sprawdzWynikLokalny, zgodnoscZGitHub, type OdczytLokalny } from './lokalneRepozytorium';

const poprawny = {
  status: 'ODCZYTANO', sciezka: 'C:/Projekty/Aplikacja', galaz: 'main', commitSha: 'a'.repeat(40), zmiany: 0, nieSledzone: 1,
  upstream: 'origin/main', doPrzodu: 0, zaZdalnym: 0, zdalnyUrl: 'https://github.com/a/b.git', czas: '2026-12-14T10:00:00.000Z',
};
const odczyt = (zmiany: Partial<OdczytLokalny> = {}): OdczytLokalny => ({ ...poprawny, ...zmiany } as OdczytLokalny);

describe('sprawdzWynikLokalny', () => {
  it('przyjmuje poprawny odczyt i błąd kontrolowany przez Hub', () => {
    expect(sprawdzWynikLokalny(poprawny)).toEqual(poprawny);
    expect(sprawdzWynikLokalny({ status: 'BLAD', kod: 'NIE_REPOZYTORIUM', komunikat: 'Ten folder nie jest repozytorium Git.' }))
      .toEqual({ status: 'BLAD', kod: 'NIE_REPOZYTORIUM', komunikat: 'Ten folder nie jest repozytorium Git.' });
  });

  it('odrzuca nieznany kod błędu, brakujące pola i liczby ujemne', () => {
    expect(() => sprawdzWynikLokalny({ status: 'BLAD', kod: 'INNY', komunikat: 'x' })).toThrow();
    expect(() => sprawdzWynikLokalny({ ...poprawny, zmiany: undefined })).toThrow();
    expect(() => sprawdzWynikLokalny({ ...poprawny, zmiany: -1 })).toThrow();
    expect(() => sprawdzWynikLokalny('tekst')).toThrow();
  });
});

describe('zgodnoscZGitHub', () => {
  const sha = 'a'.repeat(40);
  it('porównuje HEAD tylko z obserwacją domyślnej gałęzi', () => {
    expect(zgodnoscZGitHub(odczyt(), 'main', sha)).toBe('ZGODNY');
    expect(zgodnoscZGitHub(odczyt({ commitSha: 'b'.repeat(40) }), 'main', sha)).toBe('ROZNY');
    expect(zgodnoscZGitHub(odczyt({ galaz: 'feature' }), 'main', sha)).toBe('INNA_GALAZ');
    expect(zgodnoscZGitHub(odczyt({ commitSha: null }), 'main', sha)).toBe('BRAK_COMMITU');
  });
  it('bez obserwacji GitHub lub domyślnej gałęzi nie tworzy porównania', () => {
    expect(zgodnoscZGitHub(odczyt(), 'main', undefined)).toBe('BRAK_OBSERWACJI');
    expect(zgodnoscZGitHub(odczyt(), undefined, sha)).toBe('BRAK_OBSERWACJI');
  });
});
