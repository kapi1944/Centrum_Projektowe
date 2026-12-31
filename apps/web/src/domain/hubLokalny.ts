import type { KopiaZapasowa } from './kopieZapasowe';
import type { ZnalezioneRepozytorium } from './importProjektow';

// Port lokalnego Huba: kopie na dysku i skan folderów. Kształt odpowiedzi: packages/contracts.
export interface OpisKopii { nazwa: string; zapisano: string; rozmiar: number }
export interface BladHuba { status: 'BLAD'; komunikat: string }
export interface HubLokalny {
  zapiszKopie(kopia: KopiaZapasowa): Promise<{ status: 'ZAPISANO' | 'BEZ_ZMIAN'; kopia: OpisKopii; katalog: string } | BladHuba>;
  listaKopii(): Promise<{ status: 'ODCZYTANO'; kopie: OpisKopii[]; katalog: string } | BladHuba>;
  odczytajKopie(nazwa: string): Promise<{ status: 'ODCZYTANO'; tresc: string } | BladHuba>;
  skanuj(katalogi: string[]): Promise<{ status: 'ODCZYTANO'; repozytoria: ZnalezioneRepozytorium[]; ostrzezenia: string[] } | BladHuba>;
}
export type StanKopii =
  | { rodzaj: 'OCZEKUJE' }
  | { rodzaj: 'PUSTA' }
  | { rodzaj: 'ZAPISYWANIE' }
  | { rodzaj: 'ZAPISANA'; zapisano: string; katalog: string }
  | { rodzaj: 'BLAD'; komunikat: string };
