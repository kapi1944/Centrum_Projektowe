import { useCallback, useEffect, useRef, useState } from 'react';
import type { HubLokalny, StanKopii } from '../../domain/hubLokalny';
import type { DaneKopii } from '../../domain/kopieZapasowe';
import type { RepozytoriumProjektowe } from '../../domain/repozytorium';

const opoznienieZapisu = 3000;
const ponowPoBledzie = 60_000;
const zapisywanie: StanKopii = { rodzaj: 'ZAPISYWANIE' };

export interface KopiaAutomatyczna { stan: StanKopii; zapiszTeraz: () => Promise<StanKopii> }

/** Po uruchomieniu i po każdej zmianie danych przekazuje pełny eksport do Huba. Hub pomija kopię bez zmian. */
export function useKopiaAutomatyczna(repozytorium: RepozytoriumProjektowe, hub: HubLokalny | undefined, gotowe: boolean, dane: DaneKopii): KopiaAutomatyczna {
  const [stan, ustawStan] = useState<StanKopii>({ rodzaj: 'OCZEKUJE' });
  const [proba, ustawProbe] = useState(0);
  const numer = useRef(0);
  // Sam obiekt danych powstaje przy każdym renderze; zmianę zapisu widać po zmianie którejś z list.
  const poprzednie = useRef<DaneKopii | null>(null);
  const [rewizja, ustawRewizje] = useState(0);
  const [sprawdzonaRewizja, ustawSprawdzonaRewizje] = useState(-1);
  useEffect(() => {
    const byly = poprzednie.current;
    if (byly && (Object.keys(dane) as (keyof DaneKopii)[]).every((pole) => byly[pole] === dane[pole])) return;
    poprzednie.current = dane;
    ustawRewizje((obecna) => obecna + 1);
  }, [dane]);

  const zapiszTeraz = useCallback(async (): Promise<StanKopii> => {
    const biezacy = ++numer.current;
    let nowy: StanKopii;
    if (!hub) nowy = { rodzaj: 'BLAD', komunikat: 'Lokalny Hub jest niedostępny.' };
    else {
      try {
        const kopia = await repozytorium.eksportujKopie();
        // Pusta baza nie ma czego chronić, a jej kopia mogłaby wyglądać jak aktualne dane.
        if (Object.values(kopia.data).every((magazyn) => magazyn.length === 0)) nowy = { rodzaj: 'PUSTA' };
        else {
          const wynik = await hub.zapiszKopie(kopia);
          nowy = wynik.status === 'BLAD' ? { rodzaj: 'BLAD', komunikat: wynik.komunikat } : { rodzaj: 'ZAPISANA', zapisano: wynik.kopia.zapisano, katalog: wynik.katalog };
        }
      } catch (blad) { nowy = { rodzaj: 'BLAD', komunikat: blad instanceof Error ? blad.message : 'Nie udało się przygotować kopii.' }; }
    }
    if (biezacy === numer.current) { ustawStan(nowy); ustawSprawdzonaRewizje(rewizja); }
    return nowy;
  }, [hub, repozytorium, rewizja]);

  useEffect(() => {
    if (!hub || !gotowe) return;
    const zegar = setTimeout(() => void zapiszTeraz(), opoznienieZapisu);
    return () => clearTimeout(zegar);
  }, [hub, gotowe, proba, zapiszTeraz]);

  useEffect(() => {
    if (!hub || stan.rodzaj !== 'BLAD') return;
    const ponowienie = setTimeout(() => ustawProbe((obecna) => obecna + 1), ponowPoBledzie);
    return () => clearTimeout(ponowienie);
  }, [hub, stan]);

  // Od zmiany danych do zapisu poprzednia kopia nie jest już aktualna. Błąd zostaje widoczny do udanej próby.
  const nieaktualny = Boolean(hub) && gotowe && stan.rodzaj !== 'BLAD' && sprawdzonaRewizja !== rewizja;
  return { stan: nieaktualny ? zapisywanie : stan, zapiszTeraz };
}
