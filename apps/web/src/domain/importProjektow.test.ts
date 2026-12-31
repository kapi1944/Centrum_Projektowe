import { describe, expect, it } from 'vitest';
import { adresPrzegladarki, polaczenieZKandydata, przygotujKandydatow, type ZnalezioneRepozytorium } from './importProjektow';
import { sprawdzPolaczenie } from './kontekstRepozytorium';
import { utworzProjekt } from './operacje';

const czas = '2026-12-31T12:00:00.000Z';
const repo = (zmiany: Partial<ZnalezioneRepozytorium>): ZnalezioneRepozytorium => ({
  sciezka: 'C:\\repo\\aplikacja', folder: 'aplikacja', rodzaj: 'REPOZYTORIUM', zdalnyUrl: 'https://github.com/kapi/aplikacja.git', glownaGalaz: 'main', galaz: 'main',
  commitSha: 'a'.repeat(40), ostatniCommit: '2026-12-01T10:00:00+01:00', zmiany: 0, nieSledzone: 0, technologie: ['Node.js'], dokumentacja: ['README.md'], ...zmiany,
});
const pusty = { projekty: [], polaczeniaRepozytoriow: [] };

describe('Kandydaci importu', () => {
  it('sprowadza adresy do jednej postaci i odrzuca dane logowania', () => {
    expect(adresPrzegladarki('https://github.com/kapi/x.git/')).toBe('https://github.com/kapi/x');
    expect(adresPrzegladarki('git@github.com:kapi/x.git')).toBe('https://github.com/kapi/x');
    expect(adresPrzegladarki('ssh://git@github.com/kapi/x.git')).toBe('https://github.com/kapi/x');
    for (const zly of [null, 'https://a:b@github.com/kapi/x', 'C:\\kopia\\x', 'file:///c/x']) expect(adresPrzegladarki(zly)).toBeNull();
  });

  it('łączy klony i worktree jednego repozytorium, a za główny folder bierze zwykły klon', () => {
    const wynik = przygotujKandydatow([
      repo({ sciezka: 'C:\\repo\\drzewo', folder: 'drzewo', rodzaj: 'WORKTREE', ostatniCommit: '2026-12-30T10:00:00Z' }),
      repo({ zdalnyUrl: 'git@github.com:KAPI/Aplikacja.git' }),
      repo({ sciezka: 'C:\\repo\\bez', folder: 'bez', zdalnyUrl: null }),
    ], pusty);
    expect(wynik.map((kandydat) => [kandydat.nazwa, kandydat.glowne.folder, kandydat.inneKopie.length])).toEqual([['Aplikacja', 'aplikacja', 1], ['bez', 'bez', 0]]);
  });

  it('rozpoznaje repozytorium z rejestru po adresie lub ścieżce i projekt o tej samej nazwie', () => {
    const projekt = utworzProjekt('Mapa Dysków', 'p1', czas);
    const zapisane = polaczenieZKandydata(przygotujKandydatow([repo({})], pusty)[0], 'p1', 'r1', czas);
    const [poAdresie] = przygotujKandydatow([repo({ sciezka: 'D:\\inny' })], { projekty: [projekt], polaczeniaRepozytoriow: [zapisane] });
    expect(poAdresie.istniejace?.id).toBe('r1');
    const [poSciezce] = przygotujKandydatow([repo({ sciezka: 'c:/repo/APLIKACJA/', zdalnyUrl: null })], { projekty: [projekt], polaczeniaRepozytoriow: [zapisane] });
    expect(poSciezce.istniejace?.id).toBe('r1');
    const [poNazwie] = przygotujKandydatow([repo({ folder: 'Mapa_Dysków', zdalnyUrl: 'https://github.com/kapi/Foldex' })], { projekty: [projekt], polaczeniaRepozytoriow: [] });
    expect(poNazwie).toMatchObject({ nazwa: 'Foldex', istniejace: null, podobnyProjektId: 'p1' });
  });

  it('tworzy poprawny rekord wyłącznie z odczytanych faktów', () => {
    for (const [zmiany, dostawca] of [[{}, 'GITHUB'], [{ zdalnyUrl: null, glownaGalaz: null }, 'LOKALNE'], [{ zdalnyUrl: 'https://git.example/x' }, 'INNY']] as const) {
      const rekord = polaczenieZKandydata(przygotujKandydatow([repo(zmiany)], pusty)[0], 'p1', 'r1', czas);
      expect(sprawdzPolaczenie(rekord)).toBe(true);
      expect(rekord).toMatchObject({ dostawca, weryfikacja: 'NIEZWERYFIKOWANE', sciezkaLokalna: 'C:\\repo\\aplikacja' });
    }
  });
});
