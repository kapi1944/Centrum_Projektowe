#!/usr/bin/env node
// Rejestr zadań agentów: jeden plik JSON na zadanie w katalogu `zadania/`.
// Niezależny od dostawcy AI, bez zależności. Zasady: docs/agents/WSPOLPRACA_AGENTOW.md.
//   node skrypty/zadania.mjs sprawdz              walidacja plików i kolizji rezerwacji w bieżącym drzewie
//   node skrypty/zadania.mjs przeglad [--json]    zadania ze wszystkich gałęzi lokalnych i origin + kolizje
//   node skrypty/zadania.mjs pr <gałąź> <baza>    czy zmiany gałęzi mieszczą się w rezerwacji jej zadania
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const STATUSY = ['PLANOWANE', 'W_TOKU', 'RECENZJA', 'ZABLOKOWANE', 'ZAKONCZONE', 'ANULOWANE'];
export const RYZYKA = ['R0', 'R1', 'R2', 'R3'];
export const WYNIKI = ['PASS', 'FAIL', 'BLOCKED', 'NOT_TESTED'];
// Ukończone zadanie trzyma pliki, dopóki nie jest na main; `czekaNaScalenie` ustala zbierzZGalezi.
export const rezerwuje = (z) => ['W_TOKU', 'RECENZJA', 'ZABLOKOWANE'].includes(z.status) || (z.status === 'ZAKONCZONE' && z.czekaNaScalenie === true);
const WZOR_ID = /^[A-Z]{2,5}-\d{2,}(\.\d+)*$/;
const WZOR_SCIEZKI = /^(?:(?!\.{1,2}\/)[^*\\:/]+\/)*(?!\.{1,2}(?:\/|$))[^*\\:/]+(?:\/\*\*)?$/;
// Zmiana wyłącznie w tych miejscach (R0) nie wymaga pliku zadania.
const BEZ_ZADANIA = /^(docs\/.+|zadania\/.+|(?!\.)(?!(.*\/)?(agents|claude)\.md$).+\.md)$/i;
const CO_NAJMNIEJ_R2 = /^(\.github|packages\/contracts)\/|^apps\/web\/src\/(infrastructure\/repozytoriumIndexedDb|domain\/kopieZapasowe)\.ts$/i;
// Obszary wspólne: naraz jedno zadanie, nawet gdy rezerwuje inny plik obszaru. PR musi mieć je zarezerwowane jawnie.
export const OBSZARY_WSPOLNE = {
  'zależności npm': /(^|\/)package(-lock)?\.json$/i,
  'konfiguracja globalna': /^(\.github|\.claude|\.agents)(\/|$)|^(agents|claude)\.md$|^(tsconfig|eslint)[^/]*$|^\.(editorconfig|gitattributes|gitignore|npmrc|nvmrc)$/i,
  'schemat danych': /^apps\/web\/src\/(infrastructure\/repozytoriumIndexedDb|domain\/kopieZapasowe)\.ts$/i,
  'packages/contracts': /^packages\/contracts(\/|$)/i,
};

const nazwaAgenta = (w) => String(w).trim().toLowerCase();
const tekst = (w) => typeof w === 'string' && w.trim().length > 0;
/** Tylko główna gałąź, lokalna lub pobrana; `release/main` nią nie jest. */
export const czyMain = (ref) => /^refs\/(heads|remotes\/[^/]+)\/main$/.test(ref);
const listaTekstow = (w) => Array.isArray(w) && w.every(tekst);
const data = (w) => tekst(w) && /^\d{4}-\d{2}-\d{2}T/.test(w) && !Number.isNaN(Date.parse(w));

export function sprawdzZadanie(z, nazwaPliku) {
  const bledy = [];
  const wymagaj = (warunek, opis) => { if (!warunek) bledy.push(`${nazwaPliku}: ${opis}`); };
  if (!z || typeof z !== 'object' || Array.isArray(z)) return [`${nazwaPliku}: oczekiwano obiektu JSON`];
  wymagaj(z.wersja === 1, 'wersja musi wynosić 1');
  wymagaj(tekst(z.id) && WZOR_ID.test(z.id), 'niepoprawne id (np. CP-00.1)');
  wymagaj(nazwaPliku === `${z.id}.json`, 'nazwa pliku musi odpowiadać id');
  wymagaj(tekst(z.tytul), 'brak tytułu');
  wymagaj(STATUSY.includes(z.status), `status spoza listy: ${STATUSY.join(', ')}`);
  wymagaj(RYZYKA.includes(z.ryzyko), `ryzyko spoza listy: ${RYZYKA.join(', ')}`);
  wymagaj(tekst(z.wykonawca?.agent) && tekst(z.wykonawca?.rola), 'wykonawca wymaga pól agent i rola');
  wymagaj(Array.isArray(z.zakres) && z.zakres.length > 0 && z.zakres.every((s) => tekst(s) && s.length <= 300 && WZOR_SCIEZKI.test(s)),
    'zakres: niepusta lista ścieżek względnych „plik” albo „katalog/**”, każda do 300 znaków');
  for (const pole of ['zaleznosci', 'warunkiRozpoczecia', 'warunkiZakonczenia', 'blokady', 'decyzje', 'nastepneKroki', 'commity']) {
    wymagaj(listaTekstow(z[pole]), `${pole}: oczekiwano listy tekstów (może być pusta)`);
  }
  for (const pole of ['kryteriaOdbioru', 'testy']) {
    wymagaj(Array.isArray(z[pole]) && z[pole].every((k) => tekst(k?.opis) && WYNIKI.includes(k?.wynik)),
      `${pole}: każdy wpis wymaga opisu i wyniku ${WYNIKI.join('/')}`);
  }
  wymagaj(z.pr === null || (Number.isSafeInteger(z.pr) && z.pr > 0), 'pr: numer albo null');
  wymagaj(Array.isArray(z.historia) && z.historia.length > 0 && z.historia.every((h) => data(h?.czas) && tekst(h?.zdarzenie)),
    'historia: co najmniej jeden wpis {czas ISO, zdarzenie}');
  wymagaj(!listaTekstow(z.zaleznosci) || !z.zaleznosci.includes(z.id), 'zadanie nie może zależeć od siebie');
  if (z.status !== 'PLANOWANE' && z.status !== 'ANULOWANE') {
    const segmenty = tekst(z.galaz) ? z.galaz.split('/') : [];
    wymagaj(segmenty.length === 2 && segmenty[0] !== '' && segmenty[1].startsWith(`${z.id}-`) && segmenty[1].length > `${z.id}-`.length, 'gałąź musi mieć postać <agent>/<ID>-<zakres>');
  }
  if (z.status === 'ZABLOKOWANE') wymagaj(z.blokady?.length > 0, 'status ZABLOKOWANE wymaga opisu blokady');
  if (z.status === 'ZAKONCZONE') {
    wymagaj(Array.isArray(z.testy) && z.testy.every((t) => t?.wynik !== 'FAIL' && t?.wynik !== 'BLOCKED'), 'ZAKONCZONE nie może mieć testu FAIL ani BLOCKED');
    wymagaj(Array.isArray(z.blokady) && z.blokady.length === 0, 'ZAKONCZONE nie może mieć otwartych blokad');
    wymagaj(Array.isArray(z.kryteriaOdbioru) && z.kryteriaOdbioru.length > 0 && z.kryteriaOdbioru.every((k) => k?.wynik === 'PASS'),
      'ZAKONCZONE wymaga PASS dla każdego kryterium odbioru');
    if (z.ryzyko === 'R2' || z.ryzyko === 'R3') {
      wymagaj(z.recenzja?.wynik === 'ZAAKCEPTOWANA' && tekst(z.recenzja?.recenzent) && nazwaAgenta(z.recenzja.recenzent) !== nazwaAgenta(z.wykonawca?.agent) && tekst(z.recenzja?.dowod),
        'ryzyko R2/R3 wymaga zaakceptowanej recenzji innego agenta wraz z dowodem');
    }
    if (z.ryzyko === 'R3') wymagaj(tekst(z.zgodaUzytkownika), 'ryzyko R3 wymaga zapisanej zgody użytkownika');
  }
  return bledy;
}

const rozbij = (s) => s.endsWith('/**') ? { baza: s.slice(0, -3).toLowerCase(), katalog: true } : { baza: s.toLowerCase(), katalog: false };
/** Czy rezerwacja obejmuje ścieżkę pliku. Wielkość liter pomijana, bo pracujemy na Windows. */
export const obejmuje = (rezerwacja, plik) => {
  const { baza, katalog } = rozbij(rezerwacja);
  const p = plik.toLowerCase();
  return p === baza || (katalog && p.startsWith(`${baza}/`));
};
export const nachodza = (a, b) => obejmuje(a, rozbij(b).baza) || obejmuje(b, rozbij(a).baza);

const obszaryZadania = (z) => Object.keys(OBSZARY_WSPOLNE).filter((nazwa) => z.zakres.some((s) => OBSZARY_WSPOLNE[nazwa].test(rozbij(s).baza)));

const PAR_W_OPISIE = 10;
/** `limit` kończy szukanie po tylu kolidujących parach zadań; opis pary wymienia najwyżej 10 ścieżek, resztę liczy. */
export function znajdzKolizje(zadania, limit = Infinity) {
  const aktywne = zadania.filter(rezerwuje).map((z) => ({ id: z.id, zakres: z.zakres, obszary: obszaryZadania(z) }));
  const kolizje = [];
  for (const [i, a] of aktywne.entries()) for (const b of aktywne.slice(i + 1)) {
    const wspolne = new Set();
    let dalsze = 0;
    for (const s of a.zakres) for (const t of b.zakres) {
      if (!nachodza(s, t)) continue;
      if (wspolne.size < PAR_W_OPISIE) wspolne.add(s === t ? s : `${s} ↔ ${t}`); else dalsze += 1;
    }
    const opisy = [...wspolne, ...(dalsze ? [`oraz ${dalsze} dalszych`] : []), ...a.obszary.filter((nazwa) => b.obszary.includes(nazwa)).map((nazwa) => `obszar wspólny „${nazwa}”`)];
    if (opisy.length) kolizje.push(`${a.id} i ${b.id}: ${opisy.join(', ')}`);
    if (kolizje.length >= limit) return kolizje;
  }
  return kolizje;
}

/** Zaległe zależności zadań, które już trwają. */
export function znajdzNiespelnioneZaleznosci(zadania) {
  const wedlugId = new Map(zadania.map((z) => [z.id, z]));
  return zadania.filter((z) => ['W_TOKU', 'RECENZJA', 'ZAKONCZONE'].includes(z.status))
    .flatMap((z) => z.zaleznosci.filter((id) => wedlugId.get(id)?.status !== 'ZAKONCZONE' || wedlugId.get(id).czekaNaScalenie).map((id) => `${z.id} wymaga ukończonego ${id}`));
}

/**
 * Kontrola PR: zmiana poza dokumentacją wymaga zadania tej gałęzi, zapisanego w tym samym PR, a pliki muszą leżeć w jego zakresie.
 * `naBazie` to zadania z gałęzi docelowej: ukończone zadanie nie uprawnia do nowych zmian, a zależności muszą już tam być.
 */
export function sprawdzZmianyPr(galaz, zmienionePliki, zadania, naBazie = []) {
  const otwarte = naBazie.filter((z) => z.status === 'ZAKONCZONE' && zadania.find((nowe) => nowe.id === z.id)?.status !== 'ZAKONCZONE')
    .map((z) => `${z.id}: ukończonego zadania nie otwiera się ponownie ani nie usuwa; dodaj nowe.`);
  const kodowe = zmienionePliki.filter((p) => !BEZ_ZADANIA.test(p));
  if (kodowe.length === 0 || otwarte.length) return otwarte;
  const ukonczone = new Set(naBazie.filter((z) => z.status === 'ZAKONCZONE').map((z) => z.id));
  const wlasne = zadania.filter((z) => z.galaz === galaz && zmienionePliki.includes(`zadania/${z.id}.json`) && !ukonczone.has(z.id));
  if (wlasne.length === 0) return [`Gałąź „${galaz}” zmienia pliki poza dokumentacją, a PR nie zawiera jej trwającego zadania. Zadania ukończonego na main nie używa się ponownie; dodaj nowe.`];
  const poza = kodowe.filter((p) => !wlasne.some((z) => z.zakres.some((s) => obejmuje(s, p))));
  const bledy = poza.map((p) => `Plik poza rezerwacją zadania ${wlasne.map((z) => z.id).join(', ')}: ${p}`);
  for (const [nazwa, wzor] of Object.entries(OBSZARY_WSPOLNE)) {
    if (kodowe.some((p) => wzor.test(p)) && !wlasne.some((z) => obszaryZadania(z).includes(nazwa))) bledy.push(`PR zmienia obszar wspólny „${nazwa}”, a zakres zadania nie wymienia go wprost.`);
  }
  if (kodowe.some((p) => CO_NAJMNIEJ_R2.test(p)) && !wlasne.some((z) => z.ryzyko === 'R2' || z.ryzyko === 'R3')) bledy.push('Zmiana CI, wspólnego kontraktu lub zapisu danych wymaga ryzyka co najmniej R2.');
  for (const z of wlasne) {
    if (z.status !== 'ZAKONCZONE') bledy.push(`${z.id}: przed scaleniem status musi być ZAKONCZONE (jest ${z.status}).`);
    for (const id of z.zaleznosci) if (!ukonczone.has(id)) bledy.push(`${z.id} wymaga zadania ${id} ukończonego na gałęzi docelowej.`);
  }
  return bledy;
}

export function wczytajZKatalogu(katalog) {
  const zadania = [];
  const bledy = [];
  if (!existsSync(katalog)) return { zadania, bledy };
  for (const plik of readdirSync(katalog).filter((n) => n.endsWith('.json')).sort()) {
    try {
      const z = JSON.parse(readFileSync(join(katalog, plik), 'utf8'));
      const wynik = sprawdzZadanie(z, plik);
      bledy.push(...wynik);
      if (wynik.length === 0) zadania.push(z);
    } catch (e) { bledy.push(`${plik}: niepoprawny JSON (${e.message})`); }
  }
  return { zadania, bledy };
}

const git = (korzen, ...argumenty) => execFileSync('git', ['-C', korzen, ...argumenty], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] }).trim();
// Ta sama treść wraca z wielu gałęzi, więc czas jest liczony raz na zadanie.
const czasy = new WeakMap();
const ostatniCzas = (z) => {
  if (!czasy.has(z)) czasy.set(z, z.historia.reduce((czas, h) => Math.max(czas, Date.parse(h.czas)), -Infinity));
  return czasy.get(z);
};

/** Zadania zapisane w podanym commicie lub gałęzi; nieczytelne pliki trafiają do `bledy`, bo mogą ukrywać rezerwację. */
function wczytajZGita(korzen, ref) {
  const zadania = [];
  const bledy = [];
  for (const plik of git(korzen, 'ls-tree', '--name-only', ref, 'zadania/').split('\n').filter((p) => p.endsWith('.json'))) {
    try {
      const z = JSON.parse(git(korzen, 'show', `${ref}:${plik}`));
      const wynik = sprawdzZadanie(z, plik.slice('zadania/'.length));
      if (wynik.length === 0) zadania.push(z); else bledy.push({ plik, opis: `${ref}: ${wynik.join('; ')}` });
    } catch { bledy.push({ plik, opis: `${ref}: ${plik}: niepoprawny JSON` }); }
  }
  return { zadania, bledy };
}

/** Ten sam identyfikator zarezerwowany przez różne gałęzie. */
export function znajdzSprzeczneId(zapisy) {
  const galezie = new Map();
  for (const z of zapisy) if (z.galaz && z.status !== 'ANULOWANE') galezie.set(z.id, (galezie.get(z.id) ?? new Set()).add(z.galaz));
  return [...galezie].filter(([, nazwy]) => nazwy.size > 1).map(([id, nazwy]) => `${id} ma różne gałęzie: ${[...nazwy].sort().join(', ')}`);
}

/**
 * Obowiązujący zapis każdego zadania. Zamknięte na main jest ostateczne, a plan nie zasłania rozpoczętej pracy; poza tym liczy się najnowsza historia,
 * a przy równym czasie zapis z własnej gałęzi zadania, bo main może mieć jeszcze stary plan.
 */
export function wybierzObowiazujace(zapisy) {
  const ranga = ({ z, ref }) => [Number(czyMain(ref) && ['ZAKONCZONE', 'ANULOWANE'].includes(z.status)), Number(z.status !== 'PLANOWANE'), ostatniCzas(z), Number(Boolean(z.galaz) && ref.endsWith(`/${z.galaz}`))];
  const wybrane = new Map();
  for (const zapis of zapisy) {
    const znany = wybrane.get(zapis.z.id);
    const roznica = znany ? ranga(zapis).map((w, i) => w - ranga(znany)[i]).find((r) => r !== 0) ?? 0 : 1;
    if (roznica > 0) wybrane.set(zapis.z.id, zapis);
  }
  const scalone = new Set(zapisy.filter(({ z, ref }) => czyMain(ref) && z.status === 'ZAKONCZONE').map(({ z }) => z.id));
  return [...wybrane.values()].map(({ z, ref }) => ({ ...z, zrodlo: ref, czekaNaScalenie: z.status === 'ZAKONCZONE' && !scalone.has(z.id) }))
    .sort((a, b) => a.id.localeCompare(b.id, 'pl', { numeric: true }));
}

/** Składa rejestr z zapisów wszystkich gałęzi (`{ z, ref }`) i nieczytelnych plików (`{ plik, opis }`). Używa go też Hub Centrum. */
export function zlozRejestr(zapisy, bledy) {
  // Stara gałąź może nosić dawny zapis zadania już zamkniętego na main; nie ukrywa on żadnej rezerwacji.
  const zamkniete = new Set(zapisy.filter(({ z, ref }) => czyMain(ref) && ['ZAKONCZONE', 'ANULOWANE'].includes(z.status)).map(({ z }) => `zadania/${z.id}.json`));
  return { zadania: wybierzObowiazujace(zapisy), sprzeczne: znajdzSprzeczneId(zapisy.map(({ z }) => z)), bledy: bledy.filter(({ plik }) => !zamkniete.has(plik)).map(({ opis }) => opis) };
}

export function zbierzZGalezi(korzen) {
  const galezie = git(korzen, 'for-each-ref', '--format=%(refname)', 'refs/heads', 'refs/remotes/origin').split('\n').filter((r) => r && !r.endsWith('/HEAD'));
  const zapisy = [];
  const bledy = [];
  for (const ref of galezie) {
    const odczyt = wczytajZGita(korzen, ref);
    zapisy.push(...odczyt.zadania.map((z) => ({ z, ref })));
    bledy.push(...odczyt.bledy);
  }
  return zlozRejestr(zapisy, bledy);
}

function uruchom([polecenie, ...reszta]) {
  const korzen = resolve(import.meta.dirname, '..');
  const zakoncz = (bledy, sukces) => {
    if (bledy.length) { console.error(`BŁĘDY (${bledy.length}):\n- ${bledy.join('\n- ')}`); process.exit(1); }
    console.log(sukces);
  };
  if (polecenie === 'przeglad') {
    const { zadania, sprzeczne, bledy } = zbierzZGalezi(korzen);
    const kolizje = [...znajdzKolizje(zadania), ...sprzeczne];
    if (reszta.includes('--json')) { console.log(JSON.stringify({ wersja: 1, zadania, kolizje, zaleglosci: znajdzNiespelnioneZaleznosci(zadania), bledy }, null, 2)); return; }
    for (const z of zadania) console.log(`${z.id.padEnd(9)} ${z.status.padEnd(12)} ${z.ryzyko} ${z.wykonawca.agent.padEnd(13)} ${z.pr ? `PR ${z.pr}` : '—'}  ${z.tytul}${z.czekaNaScalenie ? ' (czeka na scalenie)' : ''}${rezerwuje(z) ? `\n${' '.repeat(10)}zajęte: ${z.zakres.join(', ')}` : ''}`);
    zakoncz([...kolizje.map((k) => `Kolizja rezerwacji ${k}`), ...znajdzNiespelnioneZaleznosci(zadania), ...bledy.map((b) => `Nieczytelne zadanie ${b}`)], 'Brak kolizji rezerwacji.');
    return;
  }
  const { zadania, bledy } = wczytajZKatalogu(join(korzen, 'zadania'));
  if (polecenie === 'sprawdz') {
    const katalogi = zadania.flatMap((z) => z.zakres.filter((s) => statSync(join(korzen, s), { throwIfNoEntry: false })?.isDirectory()).map((s) => `${z.id}: katalog w zakresie zapisz jako ${s}/**`));
    zakoncz([...bledy, ...katalogi, ...znajdzKolizje(zadania).map((k) => `Kolizja rezerwacji ${k}`), ...znajdzNiespelnioneZaleznosci(zadania)], `OK: ${zadania.length} zadań, brak kolizji.`);
    return;
  }
  if (polecenie === 'pr' && reszta.length === 2) {
    const [galaz, baza] = reszta;
    const pliki = git(korzen, '-c', 'core.quotePath=false', 'diff', '--name-only', '--no-renames', baza, 'HEAD').split('\n').filter(Boolean);
    zakoncz([...bledy, ...sprawdzZmianyPr(galaz, pliki, zadania, wczytajZGita(korzen, baza).zadania)], `OK: ${pliki.length} zmienionych plików w rezerwacji gałęzi ${galaz}.`);
    return;
  }
  console.error('Użycie: node skrypty/zadania.mjs sprawdz | przeglad [--json] | pr <gałąź> <baza>');
  process.exit(2);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) uruchom(process.argv.slice(2));
