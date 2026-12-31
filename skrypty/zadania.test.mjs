import test from 'node:test';
import assert from 'node:assert/strict';
import { nachodza, obejmuje, sprawdzZadanie, sprawdzZmianyPr, znajdzKolizje, znajdzNiespelnioneZaleznosci } from './zadania.mjs';

const zadanie = (zmiany = {}) => ({
  wersja: 1, id: 'CP-01', tytul: 'Próba', status: 'W_TOKU', ryzyko: 'R1',
  wykonawca: { agent: 'claude-code', rola: 'wykonawca' }, galaz: 'claude/CP-01-proba', zakres: ['apps/hub/**'],
  zaleznosci: [], warunkiRozpoczecia: [], warunkiZakonczenia: [], blokady: [], decyzje: [], nastepneKroki: [], commity: [],
  kryteriaOdbioru: [{ opis: 'Działa', wynik: 'PASS' }], testy: [], pr: null,
  historia: [{ czas: '2026-12-31T12:00:00Z', zdarzenie: 'Start' }], ...zmiany,
});
const bledy = (zmiany) => sprawdzZadanie(zadanie(zmiany), `${zmiany.id ?? 'CP-01'}.json`);

test('poprawne zadanie nie ma błędów', () => assert.deepEqual(bledy({}), []));
test('odrzuca złą nazwę pliku, ścieżkę wychodzącą i absolutną oraz gałąź bez id', () => {
  assert.equal(sprawdzZadanie(zadanie(), 'inne.json').length, 1);
  for (const zakres of [['../x'], ['/etc'], ['C:/x'], ['apps/*.ts'], []]) assert.equal(bledy({ zakres }).length, 1, String(zakres));
  assert.equal(bledy({ galaz: 'claude/proba' }).length, 1);
});
test('ZAKONCZONE wymaga PASS wszystkich kryteriów', () => {
  assert.equal(bledy({ status: 'ZAKONCZONE', kryteriaOdbioru: [{ opis: 'A', wynik: 'NOT_TESTED' }] }).length, 1);
  assert.equal(bledy({ status: 'ZAKONCZONE', kryteriaOdbioru: [] }).length, 1);
});
test('R2 wymaga recenzji innego agenta, R3 także zgody użytkownika', () => {
  const recenzja = { recenzent: 'codex', wynik: 'ZAAKCEPTOWANA', dowod: 'PR 1' };
  assert.equal(bledy({ status: 'ZAKONCZONE', ryzyko: 'R2' }).length, 1);
  assert.equal(bledy({ status: 'ZAKONCZONE', ryzyko: 'R2', recenzja: { ...recenzja, recenzent: 'claude-code' } }).length, 1);
  assert.deepEqual(bledy({ status: 'ZAKONCZONE', ryzyko: 'R2', recenzja }), []);
  assert.equal(bledy({ status: 'ZAKONCZONE', ryzyko: 'R3', recenzja }).length, 1);
});
test('rezerwacje: katalog, plik, podobny przedrostek i wielkość liter', () => {
  assert.equal(obejmuje('apps/hub/**', 'apps/hub/src/a.ts'), true);
  assert.equal(obejmuje('apps/hub/**', 'apps/hub-inny/a.ts'), false);
  assert.equal(obejmuje('README.md', 'readme.md'), true);
  assert.equal(nachodza('apps/**', 'apps/web/src/main.tsx'), true);
  assert.equal(nachodza('apps/web/**', 'apps/hub/**'), false);
});
test('kolizje dotyczą tylko aktywnych zadań', () => {
  const drugie = zadanie({ id: 'CP-02', galaz: 'codex/CP-02-x', zakres: ['apps/hub/src/serwer.ts'] });
  assert.equal(znajdzKolizje([zadanie(), drugie]).length, 1);
  assert.equal(znajdzKolizje([zadanie(), { ...drugie, status: 'ZAKONCZONE' }]).length, 0);
});
test('trwające zadanie z nieukończoną zależnością jest zgłaszane', () => {
  assert.equal(znajdzNiespelnioneZaleznosci([zadanie({ zaleznosci: ['CP-00'] })]).length, 1);
});
test('PR: dokumentacja bez zadania, kod tylko w rezerwacji i po zakończeniu', () => {
  const gotowe = zadanie({ status: 'ZAKONCZONE' });
  assert.deepEqual(sprawdzZmianyPr('docs/x', ['docs/a.md', 'README.md'], []), []);
  assert.equal(sprawdzZmianyPr('docs/x', ['apps/hub/a.ts'], [gotowe]).length, 1);
  assert.deepEqual(sprawdzZmianyPr('claude/CP-01-proba', ['apps/hub/a.ts', 'docs/a.md'], [gotowe]), []);
  assert.equal(sprawdzZmianyPr('claude/CP-01-proba', ['apps/web/a.ts'], [gotowe]).length, 1);
  assert.equal(sprawdzZmianyPr('claude/CP-01-proba', ['apps/hub/a.ts'], [zadanie()]).length, 1);
});
