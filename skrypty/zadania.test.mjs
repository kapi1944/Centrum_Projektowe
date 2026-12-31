import test from 'node:test';
import assert from 'node:assert/strict';
import { nachodza, obejmuje, sprawdzZadanie, sprawdzZmianyPr, znajdzKolizje, znajdzNiespelnioneZaleznosci, znajdzSprzeczneId } from './zadania.mjs';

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
  for (const galaz of ['claude/proba', 'claude/CP-01.1-x', 'claude/CP-010-x', 'claude/CP-01', 'claude/CP-01-', 'CP-01-x', null]) assert.equal(bledy({ galaz }).length, 1, String(galaz));
  assert.ok(sprawdzZadanie(zadanie({ id: ['CP-01'] }), 'CP-01.json').some((b) => b.includes('niepoprawne id')));
  assert.equal(bledy({ zaleznosci: ['CP-01'] }).length, 1);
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
test('obszar wspólny ma jednego wykonawcę mimo różnych plików', () => {
  const a = zadanie({ zakres: ['packages/contracts/src/index.d.ts'] });
  assert.equal(znajdzKolizje([a, zadanie({ id: 'CP-02', zakres: ['packages/contracts/README.txt'] })]).length, 1);
  assert.equal(znajdzKolizje([zadanie({ zakres: ['package.json'] }), zadanie({ id: 'CP-02', zakres: ['apps/hub/package.json'] })]).length, 1);
  assert.equal(znajdzKolizje([a, zadanie({ id: 'CP-02', zakres: ['packages/domain/**'] })]).length, 0);
});
test('ten sam identyfikator na dwóch gałęziach jest sprzeczny, kopia tego samego zadania nie', () => {
  assert.equal(znajdzSprzeczneId([zadanie(), zadanie({ galaz: 'codex/CP-01-inne' })]).length, 1);
  assert.deepEqual(znajdzSprzeczneId([zadanie(), zadanie({ status: 'ZAKONCZONE' }), zadanie({ status: 'PLANOWANE', galaz: null })]), []);
});
test('trwające zadanie z nieukończoną zależnością jest zgłaszane', () => {
  assert.equal(znajdzNiespelnioneZaleznosci([zadanie({ zaleznosci: ['CP-00'] })]).length, 1);
});
test('PR: dokumentacja bez zadania, kod tylko w rezerwacji i po zakończeniu', () => {
  const gotowe = zadanie({ status: 'ZAKONCZONE' });
  const wpis = 'zadania/CP-01.json';
  assert.deepEqual(sprawdzZmianyPr('docs/x', ['docs/a.md', 'README.md'], []), []);
  assert.equal(sprawdzZmianyPr('docs/x', ['apps/hub/a.ts'], [gotowe]).length, 1);
  assert.deepEqual(sprawdzZmianyPr('claude/CP-01-proba', ['apps/hub/a.ts', 'docs/a.md', wpis], [gotowe]), []);
  assert.equal(sprawdzZmianyPr('claude/CP-01-proba', ['apps/web/a.ts', wpis], [gotowe]).length, 1);
  assert.equal(sprawdzZmianyPr('claude/CP-01-proba', ['apps/hub/a.ts', wpis], [zadanie()]).length, 1);
});
test('PR: ukończone wcześniej zadanie, zależność spoza main i ukryty obszar wspólny są odrzucane', () => {
  const galaz = 'claude/CP-01-proba';
  const gotowe = zadanie({ status: 'ZAKONCZONE' });
  const pliki = ['apps/hub/a.ts', 'zadania/CP-01.json'];
  assert.equal(sprawdzZmianyPr(galaz, ['apps/hub/a.ts'], [gotowe]).length, 1);
  assert.equal(sprawdzZmianyPr(galaz, pliki, [gotowe], [gotowe]).length, 1);
  assert.deepEqual(sprawdzZmianyPr(galaz, pliki, [gotowe], [zadanie({ status: 'PLANOWANE' })]), []);
  const zalezne = { ...gotowe, zaleznosci: ['CP-00'] };
  const poprzednie = zadanie({ id: 'CP-00', status: 'ZAKONCZONE', galaz: 'claude/CP-00-x' });
  assert.equal(sprawdzZmianyPr(galaz, pliki, [zalezne, poprzednie], []).length, 1);
  assert.deepEqual(sprawdzZmianyPr(galaz, pliki, [zalezne, poprzednie], [poprzednie]), []);
  assert.equal(sprawdzZmianyPr(galaz, ['apps/hub/package.json', 'zadania/CP-01.json'], [gotowe]).length, 1);
  assert.deepEqual(sprawdzZmianyPr(galaz, ['apps/hub/package.json', 'zadania/CP-01.json'], [{ ...gotowe, zakres: ['apps/hub/package.json'] }]), []);
});
