import { realpath } from 'node:fs/promises';
import type { KontrolaZadania, RejestrZadanAgentow, ZadanieAgenta } from '@centrum-projektowe/contracts';
import { rezerwuje, sprawdzZadanie, zlozRejestr, znajdzKolizje, znajdzNiespelnioneZaleznosci, type ZadanieRejestru, type ZapisZadania } from '../../../skrypty/zadania.mjs';
import { odczytajLokalneRepozytorium, uruchomGit } from './lokalneRepozytorium.ts';

// Reguły rejestru pochodzą z Centrum, a czytane repozytorium dostarcza tylko dane: jego kod nie jest uruchamiany.
const limitGalezi = 200;
const limitPlikow = 500;
const limitRozmiaru = 200_000;
const limitTekstu = 1000;
const limitListy = 100;
// Porównanie rezerwacji rośnie z kwadratem liczby ścieżek i blokuje Hub na czas liczenia.
const limitSciezekKolizji = 2000;

const skroc = (tekst: string) => tekst.length > limitTekstu ? `${tekst.slice(0, limitTekstu)}…` : tekst;
const kontrole = (lista: { opis: string; wynik: string }[]): KontrolaZadania[] => lista.map(({ opis, wynik }) => ({ opis: skroc(opis), wynik: wynik as KontrolaZadania['wynik'] }));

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
    zakres: z.zakres.map(skroc), zaleznosci: z.zaleznosci.map(skroc), kryteria: kontrole(z.kryteriaOdbioru), testy: kontrole(z.testy),
    recenzja: opiszRecenzje(z.recenzja), blokady: z.blokady.map(skroc), decyzje: z.decyzje.map(skroc), nastepneKroki: z.nastepneKroki.map(skroc),
    pr: z.pr, ostatnieZdarzenie: { czas: ostatnie.czas, zdarzenie: skroc(ostatnie.zdarzenie) }, czekaNaScalenie: z.czekaNaScalenie,
  };
}

/** `rozmiar` jest pusty, gdy lokalne repozytorium nie ma treści pliku (np. klon częściowy). */
interface PlikZadania { nazwa: string; blob: string; rozmiar: number | null }

async function plikiCommita(sciezka: string, commit: string): Promise<PlikZadania[]> {
  const wyjscie = await uruchomGit(sciezka, ['ls-tree', '-l', '-z', '--full-tree', commit, 'zadania/']);
  return wyjscie.split('\0').flatMap((linia) => {
    // Tylko zwykłe pliki: dowiązanie symboliczne (120000) ani podmoduł nie jest zadaniem.
    const wynik = /^100\d{3} blob ([a-f0-9]+) +(\d+|BAD)\tzadania\/([^/]+\.json)$/.exec(linia);
    return wynik ? [{ blob: wynik[1], rozmiar: wynik[2] === 'BAD' ? null : Number(wynik[2]), nazwa: wynik[3] }] : [];
  });
}

/** Wykonuje zadania po cztery naraz, żeby nie uruchamiać setek procesów git jednocześnie. */
async function poCztery<W, R>(lista: W[], wykonaj: (element: W) => Promise<R>): Promise<R[]> {
  const wynik: R[] = [];
  for (let i = 0; i < lista.length; i += 4) wynik.push(...await Promise.all(lista.slice(i, i + 4).map(wykonaj)));
  return wynik;
}

async function odczytajTresc(sciezka: string, plik: PlikZadania): Promise<ZapisZadania | string> {
  if (plik.rozmiar === null) return 'lokalne repozytorium nie ma treści pliku';
  if (plik.rozmiar > limitRozmiaru) return 'plik jest zbyt duży';
  try {
    // trim usuwa też BOM, który dodaje Windows PowerShell; tak samo czyta `npm run zadania`.
    const tresc: unknown = JSON.parse((await uruchomGit(sciezka, ['cat-file', 'blob', plik.blob])).trim());
    const bledy = sprawdzZadanie(tresc, plik.nazwa);
    if (bledy.length) return skroc(bledy.join('; '));
    const z = tresc as ZapisZadania;
    // Obcięta lista mogłaby ukryć nieudaną kontrolę albo blokadę, więc za długie zadanie jest zgłaszane w całości.
    const zaDluga = [z.zakres, z.zaleznosci, z.blokady, z.decyzje, z.nastepneKroki, z.kryteriaOdbioru, z.testy].some((lista) => lista.length > limitListy);
    return zaDluga ? `lista ma ponad ${limitListy} pozycji` : z;
  } catch { return 'niepoprawny JSON'; }
}

const kluczSciezki = async (sciezka: string) => { const pelna = await realpath(sciezka); return process.platform === 'win32' ? pelna.toLowerCase() : pelna; };

/** Zadania ze wszystkich gałęzi lokalnych i ostatnio pobranych z origin. Zmian bez commitu nie widać. */
export async function odczytajZadaniaAgentow(cialo: unknown, zegar: () => Date = () => new Date()): Promise<RejestrZadanAgentow> {
  const wejscie = typeof cialo === 'object' && cialo !== null ? (cialo as Record<string, unknown>).sciezka : undefined;
  // Widok czyta repozytoria sam po otwarciu, a sprawdzenie udziału sieciowego łączyłoby się z serwerem.
  if (typeof wejscie === 'string' && /^\s*[\\/]{2}/.test(wejscie)) return { status: 'BLAD', komunikat: 'Zadania są czytane tylko z folderów na tym komputerze, bez ścieżek sieciowych.' };
  const stan = await odczytajLokalneRepozytorium(wejscie);
  if (stan.status === 'BLAD') return { status: 'BLAD', komunikat: stan.komunikat };
  try {
    // Przy uszkodzonym .git program git odpowiada stanem repozytorium nadrzędnego.
    if (await kluczSciezki(stan.sciezka) !== await kluczSciezki((wejscie as string).trim())) return { status: 'BLAD', komunikat: 'Ten folder nie jest głównym folderem repozytorium Git albo jego .git jest uszkodzony.' };
    const katalogGit = await kluczSciezki((await uruchomGit(stan.sciezka, ['rev-parse', '--path-format=absolute', '--git-common-dir'])).trim());
    const wszystkie = (await uruchomGit(stan.sciezka, ['for-each-ref', '--format=%(objectname) %(refname)', 'refs/heads', 'refs/remotes/origin'])).split('\n')
      .flatMap((linia) => { const [commit, ref] = linia.trim().split(' '); return commit && ref && !ref.endsWith('/HEAD') ? [{ commit, ref }] : []; });
    // Gałęzie main decydują o tym, co jest scalone, więc limit nie może ich pominąć.
    const galezie = [...wszystkie].sort((a, b) => Number(b.ref.endsWith('/main')) - Number(a.ref.endsWith('/main'))).slice(0, limitGalezi);
    const uwagi = wszystkie.length > galezie.length ? [`Odczytano tylko ${limitGalezi} z ${wszystkie.length} gałęzi, więc lista zadań może być niepełna.`] : [];

    const commity = [...new Set(galezie.map(({ commit }) => commit))];
    const pliki = new Map((await poCztery(commity, async (commit) => [commit, await plikiCommita(stan.sciezka, commit)] as const)));
    // Większość gałęzi nosi te same pliki, więc każda treść jest czytana raz.
    const wersje = [...new Map([...pliki.values()].flat().map((plik) => [`${plik.blob}:${plik.nazwa}`, plik])).entries()];
    if (!wersje.length && !uwagi.length) return { status: 'BRAK_REJESTRU' };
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
    const sciezki = rejestr.zadania.filter(rezerwuje).reduce((suma, z) => suma + z.zakres.length, 0);
    uwagi.push(...(sciezki > limitSciezekKolizji ? [`Nie sprawdzono kolizji rezerwacji: aktywne zadania mają ponad ${limitSciezekKolizji} ścieżek.`] : znajdzKolizje(rejestr.zadania).map((opis) => `Kolizja rezerwacji ${opis}`)), ...rejestr.sprzeczne, ...znajdzNiespelnioneZaleznosci(rejestr.zadania), ...rejestr.bledy);
    const widoczne = uwagi.slice(0, limitListy).map(skroc);
    if (uwagi.length > limitListy) widoczne.push(`…oraz ${uwagi.length - limitListy} dalszych uwag.`);
    return { status: 'ODCZYTANO', katalogGit, zadania: rejestr.zadania.map(opiszZadanie), uwagi: widoczne, czas: zegar().toISOString() };
  } catch {
    return { status: 'BLAD', komunikat: 'Nie udało się odczytać rejestru zadań z tego repozytorium.' };
  }
}
