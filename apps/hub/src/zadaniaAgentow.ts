import type { KontrolaZadania, RejestrZadanAgentow, ZadanieAgenta } from '@centrum-projektowe/contracts';
import { sprawdzZadanie, zlozRejestr, znajdzKolizje, znajdzNiespelnioneZaleznosci, type ZadanieRejestru, type ZapisZadania } from '../../../skrypty/zadania.mjs';
import { odczytajLokalneRepozytorium, uruchomGit } from './lokalneRepozytorium.ts';

// Reguły rejestru pochodzą z Centrum, a czytane repozytorium dostarcza tylko dane: jego kod nie jest uruchamiany.
const limitGalezi = 200;
const limitPlikow = 500;
const limitRozmiaru = 200_000;
const limitTekstu = 1000;

const skroc = (tekst: string) => tekst.length > limitTekstu ? `${tekst.slice(0, limitTekstu)}…` : tekst;
const skrocListe = (teksty: string[]) => teksty.slice(0, 100).map(skroc);
const kontrole = (lista: { opis: string; wynik: string }[]): KontrolaZadania[] => lista.slice(0, 100).map(({ opis, wynik }) => ({ opis: skroc(opis), wynik: wynik as KontrolaZadania['wynik'] }));

function opiszRecenzje(recenzja: unknown): ZadanieAgenta['recenzja'] {
  if (typeof recenzja !== 'object' || recenzja === null) return null;
  const { recenzent, wynik } = recenzja as Record<string, unknown>;
  return typeof recenzent === 'string' && typeof wynik === 'string' ? { recenzent: skroc(recenzent), wynik: skroc(wynik) } : null;
}

function opiszZadanie(z: ZadanieRejestru): ZadanieAgenta {
  const ostatnie = z.historia.reduce((wybrane, wpis) => Date.parse(wpis.czas) >= Date.parse(wybrane.czas) ? wpis : wybrane);
  return {
    id: z.id, tytul: skroc(z.tytul), status: z.status as ZadanieAgenta['status'], ryzyko: z.ryzyko as ZadanieAgenta['ryzyko'],
    agent: skroc(z.wykonawca.agent), rola: skroc(z.wykonawca.rola), galaz: typeof z.galaz === 'string' ? skroc(z.galaz) : null,
    zakres: skrocListe(z.zakres), zaleznosci: skrocListe(z.zaleznosci), kryteria: kontrole(z.kryteriaOdbioru), testy: kontrole(z.testy),
    recenzja: opiszRecenzje(z.recenzja), blokady: skrocListe(z.blokady), decyzje: skrocListe(z.decyzje), nastepneKroki: skrocListe(z.nastepneKroki),
    pr: z.pr, ostatnieZdarzenie: { czas: ostatnie.czas, zdarzenie: skroc(ostatnie.zdarzenie) }, czekaNaScalenie: z.czekaNaScalenie,
  };
}

interface PlikZadania { nazwa: string; blob: string; rozmiar: number }

async function plikiCommita(sciezka: string, commit: string): Promise<PlikZadania[]> {
  const wyjscie = await uruchomGit(sciezka, ['ls-tree', '-l', '-z', '--full-tree', commit, 'zadania/']);
  return wyjscie.split('\0').flatMap((linia) => {
    // Tylko zwykłe pliki: dowiązanie symboliczne (120000) ani podmoduł nie jest zadaniem.
    const wynik = /^100\d{3} blob ([a-f0-9]+) +(\d+)\tzadania\/([^/]+\.json)$/.exec(linia);
    return wynik ? [{ blob: wynik[1], rozmiar: Number(wynik[2]), nazwa: wynik[3] }] : [];
  });
}

/** Wykonuje zadania po cztery naraz, żeby nie uruchamiać setek procesów git jednocześnie. */
async function poCztery<W, R>(lista: W[], wykonaj: (element: W) => Promise<R>): Promise<R[]> {
  const wynik: R[] = [];
  for (let i = 0; i < lista.length; i += 4) wynik.push(...await Promise.all(lista.slice(i, i + 4).map(wykonaj)));
  return wynik;
}

async function odczytajTresc(sciezka: string, plik: PlikZadania): Promise<ZapisZadania | string> {
  if (plik.rozmiar > limitRozmiaru) return 'plik jest zbyt duży';
  try {
    const tresc: unknown = JSON.parse(await uruchomGit(sciezka, ['cat-file', 'blob', plik.blob]));
    const bledy = sprawdzZadanie(tresc, plik.nazwa);
    return bledy.length ? skroc(bledy.join('; ')) : tresc as ZapisZadania;
  } catch { return 'niepoprawny JSON'; }
}

/** Zadania ze wszystkich gałęzi lokalnych i ostatnio pobranych z origin. Zmian bez commitu nie widać. */
export async function odczytajZadaniaAgentow(cialo: unknown, zegar: () => Date = () => new Date()): Promise<RejestrZadanAgentow> {
  const stan = await odczytajLokalneRepozytorium(typeof cialo === 'object' && cialo !== null ? (cialo as Record<string, unknown>).sciezka : undefined);
  if (stan.status === 'BLAD') return { status: 'BLAD', komunikat: stan.komunikat };
  try {
    const wszystkie = (await uruchomGit(stan.sciezka, ['for-each-ref', '--format=%(objectname) %(refname)', 'refs/heads', 'refs/remotes/origin'])).split('\n')
      .flatMap((linia) => { const [commit, ref] = linia.trim().split(' '); return commit && ref && !ref.endsWith('/HEAD') ? [{ commit, ref }] : []; });
    // Gałęzie main decydują o tym, co jest scalone, więc limit nie może ich pominąć.
    const galezie = [...wszystkie].sort((a, b) => Number(b.ref.endsWith('/main')) - Number(a.ref.endsWith('/main'))).slice(0, limitGalezi);
    const uwagi = wszystkie.length > galezie.length ? [`Odczytano ${limitGalezi} z ${wszystkie.length} gałęzi.`] : [];

    const commity = [...new Set(galezie.map(({ commit }) => commit))];
    const pliki = new Map((await poCztery(commity, async (commit) => [commit, await plikiCommita(stan.sciezka, commit)] as const)));
    // Większość gałęzi nosi te same pliki, więc każda treść jest czytana raz.
    const wersje = [...new Map([...pliki.values()].flat().map((plik) => [`${plik.blob}:${plik.nazwa}`, plik])).entries()];
    if (!wersje.length) return { status: 'BRAK_REJESTRU' };
    if (wersje.length > limitPlikow) return { status: 'BLAD', komunikat: `Rejestr ma ponad ${limitPlikow} różnych zapisów zadań. Usuń scalone gałęzie i spróbuj ponownie.` };
    const tresci = new Map(await poCztery(wersje, async ([klucz, plik]) => [klucz, await odczytajTresc(stan.sciezka, plik)] as const));

    const zapisy: { z: ZapisZadania; ref: string }[] = [];
    const bledy: { plik: string; opis: string }[] = [];
    for (const { commit, ref } of galezie) for (const { blob, nazwa } of pliki.get(commit)!) {
      const tresc = tresci.get(`${blob}:${nazwa}`)!;
      if (typeof tresc === 'string') bledy.push({ plik: `zadania/${nazwa}`, opis: `Nieczytelne zadanie ${nazwa} na ${ref.replace(/^refs\/(heads|remotes)\//, '')}: ${tresc}` });
      else zapisy.push({ z: tresc, ref });
    }
    const rejestr = zlozRejestr(zapisy, bledy);
    uwagi.push(...znajdzKolizje(rejestr.zadania).map((opis) => `Kolizja rezerwacji ${opis}`), ...rejestr.sprzeczne, ...znajdzNiespelnioneZaleznosci(rejestr.zadania), ...rejestr.bledy);
    return { status: 'ODCZYTANO', zadania: rejestr.zadania.map(opiszZadanie), uwagi: skrocListe(uwagi), czas: zegar().toISOString() };
  } catch {
    return { status: 'BLAD', komunikat: 'Nie udało się odczytać rejestru zadań z tego repozytorium.' };
  }
}
