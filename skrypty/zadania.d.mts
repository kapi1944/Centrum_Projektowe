// Typy funkcji rejestru używanych przez Hub; reguły są w zadania.mjs.
export interface ZapisZadania {
  id: string; tytul: string; status: string; ryzyko: string; galaz?: string | null; pr: number | null;
  wykonawca: { agent: string; rola: string };
  zakres: string[]; zaleznosci: string[]; blokady: string[]; decyzje: string[]; nastepneKroki: string[];
  kryteriaOdbioru: { opis: string; wynik: string }[]; testy: { opis: string; wynik: string }[];
  recenzja?: unknown; historia: { czas: string; zdarzenie: string }[];
}
export interface ZadanieRejestru extends ZapisZadania { zrodlo: string; czekaNaScalenie: boolean }
/** Pusta lista oznacza, że wartość jest poprawnym zapisem zadania. */
export function sprawdzZadanie(zadanie: unknown, nazwaPliku: string): string[];
export function zlozRejestr(zapisy: { z: ZapisZadania; ref: string }[], bledy: { plik: string; opis: string }[]): { zadania: ZadanieRejestru[]; sprzeczne: string[]; bledy: string[] };
/** Czy zadanie zajmuje teraz swoje pliki. */
export function rezerwuje(zadanie: ZadanieRejestru): boolean;
export function czyMain(ref: string): boolean;
export function znajdzKolizje(zadania: ZadanieRejestru[], limit?: number): string[];
export function znajdzNiespelnioneZaleznosci(zadania: ZadanieRejestru[]): string[];
export function zbierzZGalezi(korzen: string): { zadania: ZadanieRejestru[]; sprzeczne: string[]; bledy: string[] };
