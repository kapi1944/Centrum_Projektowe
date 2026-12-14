import { createServer as utworzSerwerHttp, type IncomingMessage, type ServerResponse } from 'node:http';
import type { StanHuba } from '@centrum-projektowe/contracts';
import { odczytajLokalneRepozytorium } from './lokalneRepozytorium.ts';

// Tylko aplikacja uruchomiona lokalnie na porcie 5173 może czytać odpowiedzi odczytu repozytorium.
const dozwoloneOrigin = new Set(['http://127.0.0.1:5173', 'http://localhost:5173']);
const sciezkaStatusuRepozytorium = '/repozytorium/status';
const limitCialaZadania = 4096;

function wyslijJson(odpowiedz: ServerResponse, kod: number, dane: unknown, naglowki: Record<string, string> = {}) {
  odpowiedz.writeHead(kod, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...naglowki });
  odpowiedz.end(JSON.stringify(dane));
}

function obsluzStatusRepozytorium(zadanie: IncomingMessage, odpowiedz: ServerResponse) {
  const origin = zadanie.headers.origin;
  if (origin !== undefined && !dozwoloneOrigin.has(origin)) {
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
    if (dlugosc > limitCialaZadania) zbytDuze = true;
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
    const sciezka = typeof cialo === 'object' && cialo !== null && !Array.isArray(cialo) ? (cialo as Record<string, unknown>).sciezka : undefined;
    void odczytajLokalneRepozytorium(sciezka).then((wynik) => wyslijJson(odpowiedz, 200, wynik, naglowkiCors));
  });
}

export function utworzSerwer(wersja: string) {
  return utworzSerwerHttp((zadanie, odpowiedz) => {
    if (zadanie.url === sciezkaStatusuRepozytorium) {
      obsluzStatusRepozytorium(zadanie, odpowiedz);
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
