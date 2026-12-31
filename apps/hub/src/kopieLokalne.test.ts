import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { strict as sprawdz } from 'node:assert';
import { after, test as testuj } from 'node:test';
import { listaKopii, odczytajKopie, wybierzDoUsuniecia, zapiszKopie } from './kopieLokalne.ts';

const katalogiTestowe: string[] = [];
after(async () => { for (const katalog of katalogiTestowe) await rm(katalog, { recursive: true, force: true }); });
async function nowyKatalog() {
  const katalog = await mkdtemp(join(tmpdir(), 'hub-kopie-'));
  katalogiTestowe.push(katalog);
  return join(katalog, 'kopie');
}
const kopia = (nazwy: string[]) => ({ kopia: { format: 'centrum-projektowe', schemaVersion: 5, appVersion: '0.0.0', exportedAt: '2026-12-31T10:00:00.000Z', data: { projekty: nazwy.map((nazwa) => ({ id: nazwa, nazwa })), wpisy: [] } } });
const zegar = (czas: string) => () => new Date(czas);

testuj('zapis tworzy pełny plik, a te same dane nie tworzą drugiego', async () => {
  const katalog = await nowyKatalog();
  const pierwszy = await zapiszKopie(kopia(['Zażółć']), katalog, zegar('2026-12-31T10:00:00Z'));
  sprawdz.equal(pierwszy.status, 'ZAPISANO');
  const drugi = await zapiszKopie({ kopia: { ...kopia(['Zażółć']).kopia, exportedAt: '2026-12-31T11:00:00.000Z' } }, katalog, zegar('2026-12-31T11:00:00Z'));
  sprawdz.equal(drugi.status, 'BEZ_ZMIAN');
  const lista = await listaKopii(katalog);
  if (lista.status !== 'ODCZYTANO') return sprawdz.fail('Oczekiwano listy.');
  sprawdz.equal(lista.kopie.length, 1);
  sprawdz.equal(lista.kopie[0].zapisano, '2026-12-31T10:00:00.000Z');
  const odczyt = await odczytajKopie({ nazwa: lista.kopie[0].nazwa }, katalog);
  if (odczyt.status !== 'ODCZYTANO') return sprawdz.fail('Oczekiwano treści.');
  sprawdz.deepEqual(JSON.parse(odczyt.tresc), kopia(['Zażółć']).kopia);
});

testuj('pusta baza i obcy format nie są zapisywane', async () => {
  const katalog = await nowyKatalog();
  sprawdz.equal((await zapiszKopie(kopia([]), katalog)).status, 'BLAD');
  for (const zly of [null, {}, { kopia: { format: 'inny' } }, { kopia: { ...kopia(['a']).kopia, data: {} } }]) sprawdz.equal((await zapiszKopie(zly, katalog)).status, 'BLAD');
  sprawdz.deepEqual(await listaKopii(katalog), { status: 'ODCZYTANO', kopie: [], katalog });
});

testuj('odczyt przyjmuje tylko nazwy kopii, bez ścieżek', async () => {
  const katalog = await nowyKatalog();
  await zapiszKopie(kopia(['a']), katalog);
  for (const nazwa of ['../tajne.json', '..\\tajne.json', 'C:\\x.json', '', 5, undefined]) sprawdz.equal((await odczytajKopie({ nazwa }, katalog)).status, 'BLAD');
});

testuj('równoległe zapisy są kolejkowane, a obce pliki nietknięte', async () => {
  const katalog = await nowyKatalog();
  await zapiszKopie(kopia(['start']), katalog, zegar('2026-12-31T08:00:00Z'));
  await writeFile(join(katalog, 'moje-notatki.json'), 'nie ruszać');
  const wyniki = await Promise.all(Array.from({ length: 30 }, (_, i) => zapiszKopie(kopia([`p${i}`]), katalog, zegar(`2026-12-31T10:${String(i).padStart(2, '0')}:00Z`))));
  sprawdz.ok(wyniki.every((wynik) => wynik.status === 'ZAPISANO'));
  const pliki = await readdir(katalog);
  // 20 najnowszych i największa („start” ma najdłuższą nazwę projektu).
  sprawdz.equal(pliki.filter((nazwa) => nazwa.startsWith('centrum-')).length, 21);
  sprawdz.ok(!pliki.some((nazwa) => nazwa.endsWith('.tmp')));
  sprawdz.equal(await readFile(join(katalog, 'moje-notatki.json'), 'utf8'), 'nie ruszać');
});

testuj('seria małych zapisów tego samego dnia nie usuwa największej kopii', async () => {
  const katalog = await nowyKatalog();
  const pelna = await zapiszKopie(kopia(Array.from({ length: 50 }, (_, i) => `projekt-${i}`)), katalog, zegar('2026-12-31T08:00:00Z'));
  for (let i = 0; i < 25; i += 1) await zapiszKopie(kopia([`m${i}`]), katalog, zegar(`2026-12-31T10:${String(i).padStart(2, '0')}:00Z`));
  const lista = await listaKopii(katalog);
  sprawdz.ok(pelna.status === 'ZAPISANO' && lista.status === 'ODCZYTANO' && lista.kopie.some((plik) => plik.nazwa === pelna.kopia.nazwa));
});

testuj('porządkowanie zostawia ostatnią kopię dnia i miesiąca', () => {
  const nazwa = (czas: string) => `centrum-${czas.replace(/[:.]/g, '-')}-0123456789abcdef.json`;
  const dzis = Array.from({ length: 25 }, (_, i) => nazwa(`2026-12-31T${String(i % 24).padStart(2, '0')}:${String(i).padStart(2, '0')}:00.000Z`));
  const dawne = [nazwa('2026-12-30T08:00:00.000Z'), nazwa('2026-12-30T20:00:00.000Z'), nazwa('2025-03-01T08:00:00.000Z'), nazwa('2025-03-09T08:00:00.000Z')];
  const usuwane = wybierzDoUsuniecia([...dzis, ...dawne, 'obcy.json']);
  sprawdz.ok(usuwane.includes(dawne[0]) && !usuwane.includes(dawne[1]) && !usuwane.includes(dawne[3]) && !usuwane.includes('obcy.json'));
  sprawdz.equal(usuwane.filter((n) => dzis.includes(n)).length, 5);
});
