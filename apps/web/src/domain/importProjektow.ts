import type { DaneKopii } from './kopieZapasowe';
import type { PolaczenieRepozytorium } from './kontekstRepozytorium';

export interface ZnalezioneRepozytorium {
  sciezka: string; folder: string; rodzaj: 'REPOZYTORIUM' | 'WORKTREE'; zdalnyUrl: string | null;
  glownaGalaz: string | null; galaz: string | null; commitSha: string | null; ostatniCommit: string | null;
  zmiany: number; nieSledzone: number; technologie: string[]; dokumentacja: string[];
}
export interface KandydatImportu {
  klucz: string; nazwa: string; adres: string | null; glowne: ZnalezioneRepozytorium;
  /** Pozostałe foldery tego samego repozytorium: dodatkowe klony i worktree. */
  inneKopie: ZnalezioneRepozytorium[];
  istniejace: PolaczenieRepozytorium | null;
  /** Projekt o tej samej nazwie bez powiązania z tym repozytorium. */
  podobnyProjektId: string | null;
}

/** Adres w postaci używanej w rejestrze: https, bez .git i końcowego ukośnika. Inne protokoły zwracają null. */
export function adresPrzegladarki(adres: string | null): string | null {
  if (!adres) return null;
  const ssh = /^(?:ssh:\/\/)?git@([^/:]+)[:/](?!\d+\/)(.+)$/.exec(adres);
  // Host bez kropki to alias z konfiguracji SSH, a nie adres strony.
  if (ssh && !ssh[1].includes('.')) return null;
  try {
    const url = new URL(ssh ? `https://${ssh[1]}/${ssh[2]}` : adres);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;
    return `${url.origin}${url.pathname}`.replace(/\/+$/, '').replace(/\.git$/i, '');
  } catch { return null; }
}
function nazwaZAdresu(adres: string | null): string {
  const koniec = adres?.split('/').at(-1) ?? '';
  try { return decodeURIComponent(koniec); } catch { return koniec; }
}
const kluczSciezki = (sciezka: string) => sciezka.replace(/\\/g, '/').replace(/\/$/, '').toLowerCase();

/** Łączy foldery tego samego repozytorium w jednego kandydata i oznacza te, które rejestr już zna. */
export function przygotujKandydatow(znalezione: ZnalezioneRepozytorium[], dane: Pick<DaneKopii, 'projekty' | 'polaczeniaRepozytoriow'>): KandydatImportu[] {
  const grupy = new Map<string, ZnalezioneRepozytorium[]>();
  for (const repo of znalezione) {
    const klucz = adresPrzegladarki(repo.zdalnyUrl)?.toLowerCase() ?? kluczSciezki(repo.sciezka);
    grupy.set(klucz, [...grupy.get(klucz) ?? [], repo]);
  }
  return [...grupy].map(([klucz, kopie]) => {
    const [glowne, ...inneKopie] = [...kopie].sort((lewe, prawe) => Number(lewe.rodzaj === 'WORKTREE') - Number(prawe.rodzaj === 'WORKTREE')
      || (Date.parse(prawe.ostatniCommit ?? '') || 0) - (Date.parse(lewe.ostatniCommit ?? '') || 0) || lewe.sciezka.localeCompare(prawe.sciezka));
    const adres = adresPrzegladarki(glowne.zdalnyUrl);
    const nazwa = nazwaZAdresu(adres) || glowne.folder;
    const sciezki = kopie.map((kopia) => kluczSciezki(kopia.sciezka));
    const istniejace = dane.polaczeniaRepozytoriow.find((repo) => (adres && adresPrzegladarki(repo.adresZdalny ?? null)?.toLowerCase() === adres.toLowerCase())
      || (repo.sciezkaLokalna && sciezki.includes(kluczSciezki(repo.sciezkaLokalna)))) ?? null;
    const nazwy = [nazwa, glowne.folder].map((tekst) => tekst.toLowerCase().replace(/[_-]+/g, ' '));
    const podobny = dane.projekty.find((projekt) => !projekt.zarchiwizowano && nazwy.includes(projekt.nazwa.trim().toLowerCase().replace(/[_-]+/g, ' ')));
    return { klucz, nazwa, adres, glowne, inneKopie, istniejace, podobnyProjektId: podobny?.id ?? null };
  }).sort((lewy, prawy) => lewy.nazwa.localeCompare(prawy.nazwa, 'pl'));
}

/** Rekord repozytorium wyłącznie z faktów odczytanych podczas skanu. */
export function polaczenieZKandydata(kandydat: KandydatImportu, projektId: string, id: string, czas: string): PolaczenieRepozytorium {
  const { glowne, adres, inneKopie } = kandydat;
  const host = adres ? new URL(adres).hostname : null;
  return {
    id, projektIds: [projektId], nazwa: kandydat.nazwa, rodzaj: 'INNE',
    dostawca: host === 'github.com' ? 'GITHUB' : host === 'gitlab.com' ? 'GITLAB' : glowne.zdalnyUrl ? 'INNY' : 'LOKALNE',
    ...(adres ? { adresZdalny: adres } : {}), sciezkaLokalna: glowne.sciezka, ...(glowne.glownaGalaz ? { domyslnaGalaz: glowne.glownaGalaz } : {}),
    weryfikacja: 'NIEZWERYFIKOWANE', utworzono: czas, zaktualizowano: czas, wersja: 1,
    notatka: [`Dodano ze skanu folderów ${czas.slice(0, 10)}.`,
      glowne.technologie.length ? `Wykryte technologie: ${glowne.technologie.join(', ')}.` : '',
      glowne.dokumentacja.length ? `Dokumentacja: ${glowne.dokumentacja.join(', ')}.` : '',
      inneKopie.length ? `Inne foldery tego repozytorium: ${inneKopie.map((kopia) => kopia.sciezka).join('; ')}.` : ''].filter(Boolean).join('\n'),
  };
}
