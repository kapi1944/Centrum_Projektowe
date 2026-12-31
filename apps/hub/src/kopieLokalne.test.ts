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
  // Wszystkie kopie z ostatnich 48 godzin zostają.
  sprawdz.equal(pliki.filter((nazwa) => nazwa.startsWith('centrum-')).length, 31);
  sprawdz.ok(!pliki.some((nazwa) => nazwa.endsWith('.tmp')));
  sprawdz.equal(await readFile(join(katalog, 'moje-notatki.json'), 'utf8'), 'nie ruszać');
});

testuj('ucięta najnowsza kopia nie jest uznawana za aktualną', async () => {
  const katalog = await nowyKatalog();
  const pierwsza = await zapiszKopie(kopia(['a']), katalog, zegar('2026-12-31T10:00:00Z'));
  if (pierwsza.status !== 'ZAPISANO') return sprawdz.fail('Oczekiwano zapisu.');
  await writeFile(join(katalog, pierwsza.kopia.nazwa), '');
  sprawdz.equal((await zapiszKopie(kopia(['a']), katalog, zegar('2026-12-31T10:01:00Z'))).status, 'ZAPISANO');
});

testuj('ostatni pełny stan przetrwa utratę danych i wiele późniejszych zapisów', () => {
  const plik = (czas: Date, rozmiar: number) => ({ nazwa: `centrum-${czas.toISOString().replace(/[:.]/g, '-')}-0123456789abcdef.json`, rozmiar });
  const minuta = (i: number) => new Date(Date.parse('2026-12-31T08:00:00Z') + i * 60_000);
  // Rano jeden duży wpis, potem rosnące dane, utrata i praca na prawie pustej bazie, także następnego dnia i po tygodniu.
  const rosnace = Array.from({ length: 10 }, (_, i) => plik(minuta(1 + i), 4000 + i * 500));
  const poUtracie = [...Array.from({ length: 250 }, (_, i) => plik(minuta(20 + i), 900 + i)), ...Array.from({ length: 30 }, (_, i) => plik(minuta(7 * 1440 + i), 1200 + i))];
  const usuwane = wybierzDoUsuniecia([plik(minuta(0), 9000), ...rosnace, ...poUtracie], minuta(7 * 1440 + 30));
  sprawdz.ok(!usuwane.includes(rosnace[9].nazwa));
  sprawdz.ok(usuwane.length > 200);
  // Przed utratą i do 20 zmian po niej w ciągu 48 godzin nic z tego dnia nie znika.
  sprawdz.deepEqual(wybierzDoUsuniecia([plik(minuta(0), 9000), ...rosnace, ...poUtracie.slice(0, 20)], minuta(60)), []);
  // Plik z datą z przyszłości (przestawiony zegar) nie skraca ochrony bieżących kopii.
  sprawdz.deepEqual(wybierzDoUsuniecia([plik(minuta(30 * 1440), 4000), ...poUtracie.slice(0, 100)], minuta(120)), []);
  // Bardzo duże kopie: poza 20 najnowszymi obowiązuje łączny limit rozmiaru.
  sprawdz.equal(wybierzDoUsuniecia(Array.from({ length: 60 }, (_, i) => plik(minuta(i), 20 * 1024 * 1024)), minuta(60)).length, 35);
});

testuj('porządkowanie zostawia ostatnią kopię dnia i miesiąca', () => {
  const nazwa = (czas: string) => `centrum-${czas.replace(/[:.]/g, '-')}-0123456789abcdef.json`;
  const dzis = Array.from({ length: 24 }, (_, i) => nazwa(`2026-12-31T${String(i).padStart(2, '0')}:00:00.000Z`));
  const dawne = [nazwa('2026-12-20T08:00:00.000Z'), nazwa('2026-12-20T20:00:00.000Z'), nazwa('2025-03-01T08:00:00.000Z'), nazwa('2025-03-09T08:00:00.000Z')];
  // Marzec 2025 mieści się też w 30 dniach z kopiami, więc zostają obie jego kopie.
  sprawdz.deepEqual(wybierzDoUsuniecia([...dzis, ...dawne, 'obcy.json'].map((plik) => ({ nazwa: plik, rozmiar: 1000 })), new Date('2026-12-31T23:30:00Z')), [dawne[0]]);
});
