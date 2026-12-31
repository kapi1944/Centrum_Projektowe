import test from 'node:test';
import assert from 'node:assert/strict';
import { nachodza, obejmuje, sprawdzZadanie, sprawdzZmianyPr, wybierzObowiazujace, znajdzKolizje, znajdzNiespelnioneZaleznosci, znajdzSprzeczneId } from './zadania.mjs';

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
  for (const zakres of [['../x'], ['/etc'], ['C:/x'], ['apps/*.ts'], ['./apps/hub/**'], ['apps//hub/**'], ['apps/hub/'], ['apps/./x'], ['.'], []]) assert.equal(bledy({ zakres }).length, 1, String(zakres));
  for (const galaz of ['claude/proba', 'claude/CP-01.1-x', 'claude/CP-010-x', 'claude/CP-01', 'claude/CP-01-', 'CP-01-x', null]) assert.equal(bledy({ galaz }).length, 1, String(galaz));
  assert.ok(sprawdzZadanie(zadanie({ id: ['CP-01'] }), 'CP-01.json').some((b) => b.includes('niepoprawne id')));
  assert.equal(bledy({ zaleznosci: ['CP-01'] }).length, 1);
});
test('ZAKONCZONE wymaga PASS wszystkich kryteriów', () => {
  assert.equal(bledy({ status: 'ZAKONCZONE', kryteriaOdbioru: [{ opis: 'A', wynik: 'NOT_TESTED' }] }).length, 1);
  assert.equal(bledy({ status: 'ZAKONCZONE', kryteriaOdbioru: [] }).length, 1);
});
test('ZAKONCZONE nie przechodzi z nieudanym testem ani otwartą blokadą', () => {
  assert.equal(bledy({ status: 'ZAKONCZONE', testy: [{ opis: 'A', wynik: 'FAIL' }] }).length, 1);
  assert.equal(bledy({ status: 'ZAKONCZONE', blokady: ['Czeka'] }).length, 1);
});
test('ukończone zadanie trzyma pliki i blokuje zależne do scalenia', () => {
  const zapis = (z, ref) => ({ z, ref });
  const gotowe = zadanie({ status: 'ZAKONCZONE' });
  const drugie = zadanie({ id: 'CP-02', galaz: 'codex/CP-02-x', zaleznosci: ['CP-01'] });
  const przed = wybierzObowiazujace([zapis(gotowe, 'refs/heads/claude/CP-01-proba'), zapis(drugie, 'refs/heads/codex/CP-02-x')]);
  assert.equal(znajdzKolizje(przed).length, 1);
  assert.equal(znajdzNiespelnioneZaleznosci(przed).length, 1);
  const po = wybierzObowiazujace([zapis(gotowe, 'refs/remotes/origin/main'), zapis(zadanie({ historia: [{ czas: '2027-01-01T00:00:00Z', zdarzenie: 'Stara gałąź' }] }), 'refs/heads/claude/CP-01-proba'), zapis(drugie, 'refs/heads/codex/CP-02-x')]);
  assert.deepEqual([znajdzKolizje(po), znajdzNiespelnioneZaleznosci(po)], [[], []]);
});
test('plan z main nie zasłania trwającej pracy z gałęzi zadania, także gdy jest nowszy', () => {
  for (const czas of ['2026-12-31T12:00:00Z', '2027-01-05T12:00:00Z']) {
    const zapisy = [{ z: zadanie({ status: 'PLANOWANE', historia: [{ czas, zdarzenie: 'Plan' }] }), ref: 'refs/remotes/origin/main' }, { z: zadanie(), ref: 'refs/heads/claude/CP-01-proba' }];
    for (const kolejnosc of [zapisy, [...zapisy].reverse()]) assert.equal(wybierzObowiazujace(kolejnosc)[0].status, 'W_TOKU');
  }
});
test('R2 wymaga recenzji innego agenta, R3 także zgody użytkownika', () => {
  const recenzja = { recenzent: 'codex', wynik: 'ZAAKCEPTOWANA', dowod: 'PR 1' };
  assert.equal(bledy({ status: 'ZAKONCZONE', ryzyko: 'R2' }).length, 1);
  assert.equal(bledy({ status: 'ZAKONCZONE', ryzyko: 'R2', recenzja: { ...recenzja, recenzent: ' Claude-Code' } }).length, 1);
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
test('PR: dokumentacja modułu bez zadania, ale zasady agentów już nie', () => {
  assert.deepEqual(sprawdzZmianyPr('docs/x', ['packages/ui/README.md', 'Centrum_Audyt.md'], []), []);
  for (const plik of ['AGENTS.md', 'CLAUDE.md', '.claude/agents/x.md', '.agents/skills/x/SKILL.md']) assert.equal(sprawdzZmianyPr('docs/x', [plik], []).length, 1, plik);
});
test('PR: nie otwiera ani nie usuwa ukończonego zadania i nie zaniża ryzyka CI', () => {
  const gotowe = zadanie({ status: 'ZAKONCZONE', zakres: ['.github/workflows/quality.yml'] });
  assert.equal(sprawdzZmianyPr('docs/x', ['zadania/CP-01.json'], [zadanie()], [gotowe]).length, 1);
  assert.equal(sprawdzZmianyPr('docs/x', ['zadania/CP-01.json'], [], [gotowe]).length, 1);
  const pliki = ['.github/workflows/quality.yml', 'zadania/CP-01.json'];
  assert.equal(sprawdzZmianyPr('claude/CP-01-proba', pliki, [gotowe]).length, 1);
  assert.deepEqual(sprawdzZmianyPr('claude/CP-01-proba', pliki, [{ ...gotowe, ryzyko: 'R2' }]), []);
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
test('kolizje: opis pary i liczba par mają granicę, a numer PR musi być zwykłą liczbą', () => {
  const zakres = Array.from({ length: 20 }, (_, i) => `${'x/'.repeat(i + 1)}**`);
  const zadania = ['CP-01', 'CP-02', 'CP-03'].map((id) => zadanie({ id, zakres }));
  assert.match(znajdzKolizje(zadania)[0], /oraz 390 dalszych$/);
  assert.equal(znajdzKolizje(zadania).length, 3);
  assert.equal(znajdzKolizje(zadania, 2).length, 2);
  for (const pr of [1e20, 0, -1, 1.5]) assert.equal(bledy({ pr }).length, 1);
  assert.equal(bledy({ zakres: ['x'.repeat(301)] }).length, 1);
});
