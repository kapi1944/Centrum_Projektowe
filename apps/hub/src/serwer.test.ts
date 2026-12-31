import { once as poczekajNaZdarzenie } from 'node:events';
import { strict as sprawdz } from 'node:assert';
import { test as testuj } from 'node:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import type { StanHuba } from '@centrum-projektowe/contracts';
import { ustalDozwoloneOrigin, utworzSerwer } from './serwer.ts';

testuj('GET /health zwraca status, wersję i aktualny czas; pozostałe żądania nie mają endpointu', async () => {
  const serwer = utworzSerwer('0.0.0');
  serwer.listen(0, '127.0.0.1');
  await poczekajNaZdarzenie(serwer, 'listening');
  try {
    const adres = serwer.address();
    sprawdz.ok(adres && typeof adres !== 'string');
    const poczatek = Date.now();
    const odpowiedz = await fetch(`http://127.0.0.1:${adres.port}/health`);
    sprawdz.equal(odpowiedz.status, 200);
    sprawdz.match(odpowiedz.headers.get('content-type') ?? '', /application\/json/);
    const stan = await odpowiedz.json() as StanHuba;
    sprawdz.deepEqual(Object.keys(stan).sort(), ['status', 'timestamp', 'version']);
    sprawdz.equal(stan.status, 'ok');
    sprawdz.equal(stan.version, '0.0.0');
    sprawdz.ok(Date.parse(stan.timestamp) >= poczatek && Date.parse(stan.timestamp) <= Date.now());
    sprawdz.equal((await fetch(`http://127.0.0.1:${adres.port}/`)).status, 404);
    sprawdz.equal((await fetch(`http://127.0.0.1:${adres.port}/health`, { method: 'POST' })).status, 404);
  } finally {
    await new Promise<void>((rozwiaz, odrzuc) => serwer.close((blad) => blad ? odrzuc(blad) : rozwiaz()));
  }
});

testuj('POST /repozytorium/status odpowiada tylko dla dozwolonego origin i JSON', async () => {
  const serwer = utworzSerwer('0.0.0');
  serwer.listen(0, '127.0.0.1');
  await poczekajNaZdarzenie(serwer, 'listening');
  try {
    const adres = serwer.address();
    sprawdz.ok(adres && typeof adres !== 'string');
    const url = `http://127.0.0.1:${adres.port}/repozytorium/status`;
    const dozwolony = 'http://127.0.0.1:5173';
    const sciezka = join(tmpdir(), 'centrum-hub-brak-repozytorium');

    const wlasciwe = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: dozwolony }, body: JSON.stringify({ sciezka }) });
    sprawdz.equal(wlasciwe.status, 200);
    sprawdz.equal(wlasciwe.headers.get('access-control-allow-origin'), dozwolony);
    const odczyt = await wlasciwe.json() as { status: string; kod?: string };
    sprawdz.equal(odczyt.status, 'BLAD');
    sprawdz.equal(odczyt.kod, 'NIE_ISTNIEJE');

    const obcy = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://obcy.example' }, body: JSON.stringify({ sciezka }) });
    sprawdz.equal(obcy.status, 403);
    sprawdz.equal(obcy.headers.get('access-control-allow-origin'), null);

    const bezJson = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain', Origin: dozwolony }, body: JSON.stringify({ sciezka }) });
    sprawdz.equal(bezJson.status, 415);

    const wstepne = await fetch(url, { method: 'OPTIONS', headers: { Origin: dozwolony, 'Access-Control-Request-Method': 'POST' } });
    sprawdz.equal(wstepne.status, 204);
    sprawdz.equal(wstepne.headers.get('access-control-allow-methods'), 'POST, OPTIONS');

    sprawdz.equal((await fetch(url, { method: 'GET', headers: { Origin: dozwolony } })).status, 405);
  } finally {
    await new Promise<void>((rozwiaz, odrzuc) => serwer.close((blad) => blad ? odrzuc(blad) : rozwiaz()));
  }
});

testuj('własny origin przyjmuje tylko adres lokalny i zastępuje domyślne', () => {
  sprawdz.deepEqual([...ustalDozwoloneOrigin('http://127.0.0.1:5183')], ['http://127.0.0.1:5183']);
  sprawdz.equal(ustalDozwoloneOrigin(undefined).has('http://127.0.0.1:5173'), true);
  for (const zly of ['*', 'https://obcy.example', 'http://127.0.0.1.obcy.example:80', 'http://192.168.0.2:5173']) sprawdz.throws(() => ustalDozwoloneOrigin(zly));
});

testuj('trasy kopii i skanu wymagają dozwolonego origin, a kopia trafia do wskazanego katalogu', async () => {
  const katalog = await mkdtemp(join(tmpdir(), 'hub-serwer-kopie-'));
  const poprzedni = process.env.CENTRUM_KATALOG_KOPII;
  process.env.CENTRUM_KATALOG_KOPII = katalog;
  const serwer = utworzSerwer('0.0.0');
  serwer.listen(0, '127.0.0.1');
  await poczekajNaZdarzenie(serwer, 'listening');
  try {
    const adres = serwer.address();
    sprawdz.ok(adres && typeof adres !== 'string');
    const wyslij = (sciezka: string, cialo: unknown, origin?: string) => fetch(`http://127.0.0.1:${adres.port}${sciezka}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...(origin ? { Origin: origin } : {}) }, body: JSON.stringify(cialo),
    });
    for (const sciezka of ['/repozytorium/zadania', '/repozytoria/skan', '/kopie/zapisz', '/kopie/lista', '/kopie/odczyt']) {
      sprawdz.equal((await wyslij(sciezka, {})).status, 403);
      sprawdz.equal((await wyslij(sciezka, {}, 'https://obcy.example')).status, 403);
      sprawdz.equal((await wyslij(sciezka, {}, 'http://localhost:5173')).status, 403);
    }
    const aplikacja = 'http://127.0.0.1:5173';
    const kopia = { format: 'centrum-projektowe', schemaVersion: 5, data: { projekty: [{ id: 'p', opis: 'x'.repeat(200_000) }], wpisy: [] } };
    const zapis = await (await wyslij('/kopie/zapisz', { kopia }, aplikacja)).json() as { status: string; katalog: string };
    sprawdz.equal(zapis.status, 'ZAPISANO');
    sprawdz.equal(zapis.katalog, katalog);
    const lista = await (await wyslij('/kopie/lista', {}, aplikacja)).json() as { kopie: unknown[] };
    sprawdz.equal(lista.kopie.length, 1);
  } finally {
    if (poprzedni === undefined) delete process.env.CENTRUM_KATALOG_KOPII; else process.env.CENTRUM_KATALOG_KOPII = poprzedni;
    await new Promise<void>((rozwiaz, odrzuc) => serwer.close((blad) => blad ? odrzuc(blad) : rozwiaz()));
    await rm(katalog, { recursive: true, force: true });
  }
});
