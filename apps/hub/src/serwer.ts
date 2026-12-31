import { createServer as utworzSerwerHttp, type IncomingMessage, type ServerResponse } from 'node:http';
import type { StanHuba } from '@centrum-projektowe/contracts';
import { listaKopii, odczytajKopie, zapiszKopie } from './kopieLokalne.ts';
import { odczytajLokalneRepozytorium } from './lokalneRepozytorium.ts';
import { skanujKatalogi } from './skanRepozytoriow.ts';
import { odczytajZadaniaAgentow } from './zadaniaAgentow.ts';

// Tylko aplikacja uruchomiona lokalnie na porcie 5173 może czytać odpowiedzi Huba.
// CENTRUM_ORIGIN zastępuje tę listę w odizolowanym środowisku deweloperskim i przyjmuje wyłącznie adres 127.0.0.1.
export function ustalDozwoloneOrigin(wlasny: string | undefined): Set<string> {
  if (!wlasny) return new Set(['http://127.0.0.1:5173', 'http://localhost:5173']);
  if (!/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(wlasny)) throw new Error('CENTRUM_ORIGIN musi mieć postać http://127.0.0.1:<port>.');
  return new Set([wlasny]);
}
const dozwoloneOrigin = ustalDozwoloneOrigin(process.env.CENTRUM_ORIGIN);

interface Trasa {
  limitCiala: number;
  /** Trasy z prywatnymi danymi lub zapisem odrzucają żądania bez nagłówka Origin i z localhost: to domyślny adres innych projektów Vite. */
  wymagaOrigin: boolean;
  wykonaj: (cialo: unknown) => Promise<unknown>;
}
const trasy: Record<string, Trasa> = {
  '/repozytorium/status': {
    limitCiala: 4096, wymagaOrigin: false,
    wykonaj: (cialo) => odczytajLokalneRepozytorium(typeof cialo === 'object' && cialo !== null && !Array.isArray(cialo) ? (cialo as Record<string, unknown>).sciezka : undefined),
  },
  '/repozytorium/zadania': { limitCiala: 4096, wymagaOrigin: true, wykonaj: odczytajZadaniaAgentow },
  '/repozytoria/skan': { limitCiala: 16_384, wymagaOrigin: true, wykonaj: skanujKatalogi },
  '/kopie/zapisz': { limitCiala: 64 * 1024 * 1024, wymagaOrigin: true, wykonaj: (cialo) => zapiszKopie(cialo) },
  '/kopie/lista': { limitCiala: 4096, wymagaOrigin: true, wykonaj: () => listaKopii() },
  '/kopie/odczyt': { limitCiala: 4096, wymagaOrigin: true, wykonaj: (cialo) => odczytajKopie(cialo) },
};

function wyslijJson(odpowiedz: ServerResponse, kod: number, dane: unknown, naglowki: Record<string, string> = {}) {
  odpowiedz.writeHead(kod, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...naglowki });
  odpowiedz.end(JSON.stringify(dane));
}

function obsluzTrase(trasa: Trasa, zadanie: IncomingMessage, odpowiedz: ServerResponse) {
  const origin = zadanie.headers.origin;
  if (origin === undefined ? trasa.wymagaOrigin : !dozwoloneOrigin.has(origin) || (trasa.wymagaOrigin && !origin.startsWith('http://127.0.0.1:'))) {
    odpowiedz.writeHead(403);
    odpowiedz.end();
    return;
  }
  const naglowkiCors: Record<string, string> = origin ? {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    Vary: 'Origin',
  } : {};
  if (zadanie.method === 'OPTIONS') {
    odpowiedz.writeHead(204, naglowkiCors);
    odpowiedz.end();
    return;
  }
  if (zadanie.method !== 'POST') {
    wyslijJson(odpowiedz, 405, { status: 'BLAD', komunikat: 'Dozwolona jest tylko metoda POST.' }, { Allow: 'POST, OPTIONS', ...naglowkiCors });
    return;
  }
  if (!zadanie.headers['content-type']?.startsWith('application/json')) {
    wyslijJson(odpowiedz, 415, { status: 'BLAD', komunikat: 'Oczekiwano JSON.' }, naglowkiCors);
    return;
  }
  const fragmenty: Buffer[] = [];
  let dlugosc = 0;
  let zbytDuze = false;
  zadanie.on('data', (fragment: Buffer) => {
    dlugosc += fragment.length;
    if (dlugosc > trasa.limitCiala) { zbytDuze = true; fragmenty.length = 0; }
    else fragmenty.push(fragment);
  });
  zadanie.on('end', () => {
    if (zbytDuze) {
      wyslijJson(odpowiedz, 413, { status: 'BLAD', komunikat: 'Żądanie jest zbyt duże.' }, naglowkiCors);
      return;
    }
    let cialo: unknown;
    try {
      cialo = JSON.parse(Buffer.concat(fragmenty).toString('utf8'));
    } catch {
      wyslijJson(odpowiedz, 400, { status: 'BLAD', komunikat: 'Nieprawidłowy JSON.' }, naglowkiCors);
      return;
    }
    trasa.wykonaj(cialo).then(
      (wynik) => wyslijJson(odpowiedz, 200, wynik, naglowkiCors),
      () => wyslijJson(odpowiedz, 500, { status: 'BLAD', komunikat: 'Hub nie wykonał operacji.' }, naglowkiCors),
    );
  });
}

export function utworzSerwer(wersja: string) {
  return utworzSerwerHttp((zadanie, odpowiedz) => {
    const trasa = Object.hasOwn(trasy, zadanie.url ?? '') ? trasy[zadanie.url!] : undefined;
    if (trasa) {
      obsluzTrase(trasa, zadanie, odpowiedz);
      return;
    }
    if (zadanie.method === 'GET' && zadanie.url === '/health') {
      const stan: StanHuba = { status: 'ok', version: wersja, timestamp: new Date().toISOString() };
      odpowiedz.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      odpowiedz.end(JSON.stringify(stan));
      return;
    }
    odpowiedz.writeHead(404);
    odpowiedz.end();
  });
}
