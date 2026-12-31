import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { strict as sprawdz } from 'node:assert';
import { after, test as testuj } from 'node:test';
import { zbierzZGalezi } from '../../../skrypty/zadania.mjs';
import { otworzIzolowane } from './izolowanyOdczytGit.ts';
import { odczytajZadaniaAgentow } from './zadaniaAgentow.ts';

const katalogiTestowe: string[] = [];
after(async () => { for (const katalog of katalogiTestowe) await rm(katalog, { recursive: true, force: true }); });
const git = (katalog: string, ...argumenty: string[]) => execFileSync('git', ['-C', katalog, '-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false', '-c', 'core.autocrlf=false', ...argumenty], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });

const zadanie = (id: string, zmiany: Record<string, unknown> = {}) => ({
  wersja: 1, id, tytul: `Zadanie ${id}`, status: 'W_TOKU', ryzyko: 'R1', wykonawca: { agent: 'codex', rola: 'wykonawca' }, galaz: `codex/${id}-proba`, zakres: [`src/${id}/**`],
  zaleznosci: [], warunkiRozpoczecia: [], warunkiZakonczenia: [], blokady: [], decyzje: [], nastepneKroki: [], commity: [],
  kryteriaOdbioru: [{ opis: 'Działa', wynik: 'PASS' }], testy: [], pr: null, historia: [{ czas: '2026-12-31T12:00:00Z', zdarzenie: 'Start' }], ...zmiany,
});
async function repozytorium(): Promise<string> {
  const katalog = await realpath(await mkdtemp(join(tmpdir(), 'hub-zadania-')));
  katalogiTestowe.push(katalog);
  git(katalog, 'init', '-b', 'main');
  git(katalog, 'commit', '--allow-empty', '-m', 'start');
  return katalog;
}
async function zapisz(katalog: string, nazwa: string, tresc: unknown) {
  await mkdir(join(katalog, 'zadania'), { recursive: true });
  await writeFile(join(katalog, 'zadania', nazwa), typeof tresc === 'string' ? tresc : JSON.stringify(tresc));
  git(katalog, 'add', '.');
  git(katalog, 'commit', '-m', nazwa);
}

testuj('łączy zadania z różnych gałęzi, a scalenie rozpoznaje po main', async () => {
  const repo = await repozytorium();
  await zapisz(repo, 'CP-01.json', zadanie('CP-01', { status: 'ZAKONCZONE', pr: 7 }));
  git(repo, 'checkout', '-b', 'codex/CP-02-proba');
  await zapisz(repo, 'CP-02.json', zadanie('CP-02', { status: 'ZABLOKOWANE', blokady: ['Brak dostępu'], decyzje: ['Który wariant?'], recenzja: { recenzent: 'claude-code', wynik: 'UWAGI', dowod: 'x' },
    historia: [{ czas: '2026-12-31T14:00:00Z', zdarzenie: 'Blokada' }, { czas: '2026-12-31T12:00:00Z', zdarzenie: 'Start' }] }));
  git(repo, 'checkout', '-b', 'codex/CP-03-proba', 'main');
  await zapisz(repo, 'CP-03.json', zadanie('CP-03', { status: 'ZAKONCZONE' }));
  git(repo, 'checkout', 'main');

  const wynik = await odczytajZadaniaAgentow({ sciezka: repo }, () => new Date('2026-12-31T15:00:00Z'));
  if (wynik.status !== 'ODCZYTANO') return sprawdz.fail('Oczekiwano rejestru.');
  sprawdz.deepEqual(wynik.zadania.map((z) => [z.id, z.status, z.czekaNaScalenie]), [['CP-01', 'ZAKONCZONE', false], ['CP-02', 'ZABLOKOWANE', false], ['CP-03', 'ZAKONCZONE', true]]);
  sprawdz.equal(wynik.zadania[0].pr, 7);
  sprawdz.deepEqual(wynik.zadania[1].blokady, ['Brak dostępu']);
  sprawdz.deepEqual(wynik.zadania[1].recenzja, { recenzent: 'claude-code', wynik: 'UWAGI' });
  sprawdz.equal(wynik.zadania[1].ostatnieZdarzenie.zdarzenie, 'Blokada');
  sprawdz.deepEqual(wynik.uwagi, []);
  sprawdz.equal(wynik.czas, '2026-12-31T15:00:00.000Z');
});

testuj('zgłasza kolizję i nieczytelne zadanie, nie ukrywając pozostałych', async () => {
  const repo = await repozytorium();
  await zapisz(repo, 'CP-01.json', zadanie('CP-01', { zakres: ['src/**'] }));
  await zapisz(repo, 'CP-02.json', zadanie('CP-02'));
  await zapisz(repo, 'CP-03.json', '{ zepsute');
  await zapisz(repo, 'CP-04.json', zadanie('CP-04', { tytul: 'x'.repeat(200_001) }));
  const wynik = await odczytajZadaniaAgentow({ sciezka: repo });
  if (wynik.status !== 'ODCZYTANO') return sprawdz.fail('Oczekiwano rejestru.');
  sprawdz.equal(wynik.zadania.length, 2);
  sprawdz.equal(wynik.uwagi.length, 3);
  sprawdz.match(wynik.uwagi[0], /Kolizja rezerwacji CP-01 i CP-02/);
  sprawdz.match(wynik.uwagi[1], /CP-03\.json na main: niepoprawny JSON/);
  sprawdz.match(wynik.uwagi[2], /CP-04\.json na main: plik jest zbyt duży/);
});

testuj('odróżnia brak rejestru od błędu odczytu', async () => {
  const repo = await repozytorium();
  sprawdz.deepEqual(await odczytajZadaniaAgentow({ sciezka: repo }), { status: 'BRAK_REJESTRU' });
  for (const cialo of [null, {}, { sciezka: 'wzgledna' }, { sciezka: join(repo, 'brak') }]) sprawdz.equal((await odczytajZadaniaAgentow(cialo)).status, 'BLAD');
});

testuj('nie uruchamia skryptu z czytanego repozytorium', async () => {
  const repo = await repozytorium();
  const znacznik = join(repo, 'uruchomiono');
  await mkdir(join(repo, 'skrypty'));
  await writeFile(join(repo, 'skrypty', 'zadania.mjs'), `import { writeFileSync } from 'node:fs'; writeFileSync(${JSON.stringify(znacznik)}, 'x');`);
  await writeFile(join(repo, 'package.json'), JSON.stringify({ scripts: { zadania: 'node skrypty/zadania.mjs' } }));
  await zapisz(repo, 'CP-01.json', zadanie('CP-01'));
  sprawdz.equal((await odczytajZadaniaAgentow({ sciezka: repo })).status, 'ODCZYTANO');
  sprawdz.equal(existsSync(znacznik), false);
});

testuj('odrzuca ścieżkę sieciową bez sięgania do niej', async () => {
  for (const sciezka of ['\\\\serwer.invalid\\udzial', '//serwer.invalid/udzial', '\\\\?\\UNC\\serwer.invalid\\udzial', ' \\\\serwer.invalid\\udzial']) {
    const wynik = await odczytajZadaniaAgentow({ sciezka });
    // Poza Windows zapis z ukośnikami wstecznymi nie jest ścieżką bezwzględną, więc odpada wcześniej.
    sprawdz.match(wynik.status === 'BLAD' ? wynik.komunikat : '', isAbsolute(sciezka.trim()) ? /bez ścieżek sieciowych/ : /bezwzględną ścieżkę/);
  }
});

testuj('nie pokazuje zadań repozytorium nadrzędnego przy uszkodzonym .git', async () => {
  const repo = await repozytorium();
  await zapisz(repo, 'CP-01.json', zadanie('CP-01'));
  await mkdir(join(repo, 'podprojekt', '.git', 'objects'), { recursive: true });
  sprawdz.equal((await odczytajZadaniaAgentow({ sciezka: join(repo, 'podprojekt') })).status, 'BLAD');
  // Wygląda jak repozytorium, ale Git je odrzuca; nie może wtedy otworzyć nadrzędnego.
  await mkdir(join(repo, 'podprojekt', '.git', 'refs'));
  await writeFile(join(repo, 'podprojekt', '.git', 'HEAD'), 'zepsuty');
  sprawdz.match(JSON.stringify(await odczytajZadaniaAgentow({ sciezka: join(repo, 'podprojekt') })), /BRAK_REJESTRU/);
});

testuj('zgłasza plik bez lokalnej treści i zadanie z za długą listą', async () => {
  const repo = await repozytorium();
  await zapisz(repo, 'CP-01.json', zadanie('CP-01'));
  const blob = git(repo, 'rev-parse', 'HEAD:zadania/CP-01.json').trim();
  await rm(join(repo, '.git', 'objects', blob.slice(0, 2), blob.slice(2)), { force: true });
  let wynik = await odczytajZadaniaAgentow({ sciezka: repo });
  sprawdz.match(wynik.status === 'ODCZYTANO' ? wynik.uwagi[0] : '', /CP-01\.json na main: lokalne repozytorium nie ma treści pliku/);

  const inne = await repozytorium();
  await zapisz(inne, 'CP-02.json', zadanie('CP-02', { testy: Array.from({ length: 101 }, (_, i) => ({ opis: `T${i}`, wynik: i === 100 ? 'FAIL' : 'PASS' })) }));
  wynik = await odczytajZadaniaAgentow({ sciezka: inne });
  sprawdz.match(wynik.status === 'ODCZYTANO' ? wynik.uwagi[0] : '', /CP-02\.json na main: lista ma ponad 100 pozycji/);
});

testuj('czyta plik z BOM i rozpoznaje worktree tego samego repozytorium', async () => {
  const repo = await repozytorium();
  await zapisz(repo, 'CP-01.json', `\uFEFF${JSON.stringify(zadanie('CP-01'))}`);
  const drugi = `${repo}-worktree`;
  katalogiTestowe.push(drugi);
  git(repo, 'worktree', 'add', drugi, '-b', 'drugi');
  const [a, b] = await Promise.all([repo, drugi].map((sciezka) => odczytajZadaniaAgentow({ sciezka })));
  if (a.status !== 'ODCZYTANO' || b.status !== 'ODCZYTANO') return sprawdz.fail('Oczekiwano rejestru.');
  sprawdz.equal(a.zadania.length, 1);
  sprawdz.equal(a.katalogGit, b.katalogGit);
});

testuj('mówi o pominiętych gałęziach także wtedy, gdy nie znalazł zadań', async () => {
  const repo = await repozytorium();
  const commit = git(repo, 'rev-parse', 'HEAD').trim();
  execFileSync('git', ['-C', repo, 'update-ref', '--stdin'], { input: Array.from({ length: 200 }, (_, i) => `create refs/heads/g${i} ${commit}\n`).join('') });
  const wynik = await odczytajZadaniaAgentow({ sciezka: repo });
  sprawdz.match(wynik.status === 'ODCZYTANO' ? wynik.uwagi[0] : '', /Odczytano tylko 200 z 201 gałęzi/);
});

testuj('przy zbyt wielu ścieżkach pomija porównanie i mówi o tym', async () => {
  const repo = await repozytorium();
  await mkdir(join(repo, 'zadania'));
  for (let i = 10; i < 31; i += 1) await writeFile(join(repo, 'zadania', `CP-${i}.json`), JSON.stringify(zadanie(`CP-${i}`, { zakres: Array.from({ length: 100 }, (_, n) => `wspolne/${n}`) })));
  git(repo, 'add', '.');
  git(repo, 'commit', '-m', 'wiele');
  const wynik = await odczytajZadaniaAgentow({ sciezka: repo });
  sprawdz.deepEqual(wynik.status === 'ODCZYTANO' ? wynik.uwagi : [], ['Nie sprawdzono kolizji rezerwacji: aktywne zadania mają ponad 1000 ścieżek.']);
});

testuj('nie idzie za .git, który odsyła poza repozytorium', async () => {
  const zewnetrzne = async (przygotuj: (repo: string) => Promise<void>) => {
    const repo = await repozytorium();
    await zapisz(repo, 'CP-01.json', zadanie('CP-01'));
    await przygotuj(repo);
    const wynik = await odczytajZadaniaAgentow({ sciezka: repo });
    sprawdz.match(wynik.status === 'BLAD' ? wynik.komunikat : 'odczytano', /odsyła poza zwykłe repozytorium/);
  };
  await zewnetrzne((repo) => writeFile(join(repo, '.git', 'commondir'), '//serwer.invalid/x\n'));
  for (const wpis of ['//serwer.invalid/x/objects', '"\\057\\057serwer.invalid/x/objects"', '\\??\\UNC\\serwer.invalid\\x']) {
    await zewnetrzne((repo) => writeFile(join(repo, '.git', 'objects', 'info', 'alternates'), `${wpis}\n`));
  }
  for (const miejsce of [['refs', 'heads', 'x'], ['objects', 'zz'], ['reftable']]) await zewnetrzne(async (repo) => {
    await mkdir(join(repo, 'cel'));
    await symlink(join(repo, 'cel'), join(repo, '.git', ...miejsce), 'junction');
  });
  for (const cel of ['//serwer.invalid/x/.git', '\\??\\UNC\\serwer.invalid\\x']) {
    const wskaznik = await realpath(await mkdtemp(join(tmpdir(), 'hub-zadania-')));
    katalogiTestowe.push(wskaznik);
    await writeFile(join(wskaznik, '.git'), `gitdir: ${cel}\n`);
    sprawdz.match(JSON.stringify(await odczytajZadaniaAgentow({ sciezka: wskaznik })), /odsyła poza zwykłe repozytorium/);
  }
  // Dowiązanie w środku ścieżki.
  const repo = await repozytorium();
  const posredni = await realpath(await mkdtemp(join(tmpdir(), 'hub-zadania-')));
  katalogiTestowe.push(posredni);
  await symlink(repo, join(posredni, 'link'), 'junction');
  await writeFile(join(posredni, '.git'), 'gitdir: link/.git\n');
  sprawdz.match(JSON.stringify(await odczytajZadaniaAgentow({ sciezka: posredni })), /odsyła poza zwykłe repozytorium/);
});

testuj('nie wczytuje ustawień czytanego repozytorium', async () => {
  const repo = await repozytorium();
  await zapisz(repo, 'CP-01.json', zadanie('CP-01'));
  // Git przerywa pracę na niepoprawnym pliku ustawień, więc udany odczyt dowodzi, że go nie otworzył.
  await writeFile(join(repo, '.git', 'config'), '[niepoprawne');
  await writeFile(join(repo, '.git', 'config.worktree'), '[niepoprawne');
  sprawdz.throws(() => git(repo, 'for-each-ref'));
  sprawdz.equal((await odczytajZadaniaAgentow({ sciezka: repo })).status, 'ODCZYTANO');
});

testuj('nie otwiera folderu jako repozytorium bez kopii roboczej, gdy jego .git jest niepełny', async () => {
  const repo = await repozytorium();
  await zapisz(repo, 'CP-01.json', zadanie('CP-01'));
  for (const nazwa of ['HEAD', 'config', 'objects', 'refs']) await cp(join(repo, '.git', nazwa), join(repo, nazwa), { recursive: true });
  await rm(join(repo, '.git', 'HEAD'));
  sprawdz.match(JSON.stringify(await odczytajZadaniaAgentow({ sciezka: repo })), /nie jest głównym folderem/);
});

testuj('czyta te same gałęzie co git for-each-ref: spakowane, nadpisane, zdalne i symboliczne', async () => {
  const repo = await repozytorium();
  await zapisz(repo, 'CP-01.json', zadanie('CP-01', { tytul: 'Stary' }));
  git(repo, 'branch', 'gałąź/ż');
  git(repo, 'branch', 'a-b');
  git(repo, 'branch', 'a/b');
  git(repo, 'update-ref', 'refs/remotes/origin/main', 'HEAD');
  git(repo, 'symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/main');
  git(repo, 'symbolic-ref', 'refs/heads/skrot', 'refs/heads/main');
  git(repo, 'tag', '-a', 'v1', '-m', 'v1');
  git(repo, 'pack-refs', '--all');
  await zapisz(repo, 'CP-01.json', zadanie('CP-01', { tytul: 'Nowy' }));
  const otwarcie = await otworzIzolowane(repo);
  if (otwarcie.stan !== 'OTWARTE') return sprawdz.fail(otwarcie.stan);
  await otwarcie.repozytorium.zamknij();
  const wzorzec = git(repo, 'for-each-ref', '--format=%(objectname) %(refname)', 'refs/heads', 'refs/remotes/origin').trim().split('\n').filter((linia) => !linia.endsWith('/HEAD'));
  sprawdz.deepEqual(otwarcie.repozytorium.galezie.map(({ ref, commit }) => `${commit} ${ref}`), wzorzec);
  sprawdz.deepEqual(otwarcie.repozytorium.nieczytelne, []);

  // Uszkodzone gałęzie są zgłaszane i nie ukrywają zadań z pozostałych.
  const zepsute = { duza: 'x'.repeat(5000), 'bez-commita': 'a'.repeat(40), zera: '0'.repeat(40), zepsuta: 'x' };
  for (const [nazwa, tresc] of Object.entries(zepsute)) await writeFile(join(repo, '.git', 'refs', 'heads', nazwa), tresc);
  const wynik = await odczytajZadaniaAgentow({ sciezka: repo });
  if (wynik.status !== 'ODCZYTANO') return sprawdz.fail('Oczekiwano rejestru.');
  sprawdz.equal(wynik.zadania.length, 1);
  sprawdz.deepEqual(wynik.uwagi.map((uwaga) => /Nieczytelna gałąź refs\/heads\/([^,]+)/.exec(uwaga)?.[1]).sort(), Object.keys(zepsute).sort());
});

testuj('czyta repozytorium z identyfikatorami SHA-256', async () => {
  const repo = await realpath(await mkdtemp(join(tmpdir(), 'hub-zadania-')));
  katalogiTestowe.push(repo);
  git(repo, 'init', '-b', 'main', '--object-format=sha256');
  await zapisz(repo, 'CP-01.json', zadanie('CP-01'));
  sprawdz.equal((await odczytajZadaniaAgentow({ sciezka: repo })).status, 'ODCZYTANO');
});

testuj('przy remisie i gałęzi release/main zwraca to samo co npm run zadania', async () => {
  const repo = await repozytorium();
  const plan = { status: 'PLANOWANE', galaz: null };
  await zapisz(repo, 'CP-01.json', zadanie('CP-01', { ...plan, tytul: 'Nowy plan' }));
  git(repo, 'checkout', '-b', 'aaa/stara');
  await zapisz(repo, 'CP-01.json', zadanie('CP-01', { ...plan, tytul: 'Stary plan' }));
  git(repo, 'checkout', '-b', 'release/main', 'main');
  await zapisz(repo, 'CP-02.json', zadanie('CP-02', { status: 'ZAKONCZONE' }));
  git(repo, 'checkout', 'main');
  // Uszkodzony indeks nie ma znaczenia, bo zadania są czytane z commitów.
  await writeFile(join(repo, '.git', 'index'), 'zepsuty');
  const wynik = await odczytajZadaniaAgentow({ sciezka: repo });
  if (wynik.status !== 'ODCZYTANO') return sprawdz.fail('Oczekiwano rejestru.');
  const skrot = (lista: { id: string; tytul: string; czekaNaScalenie: boolean }[]) => lista.map((z) => [z.id, z.tytul, z.czekaNaScalenie]);
  sprawdz.deepEqual(skrot(wynik.zadania), skrot(zbierzZGalezi(repo).zadania));
  sprawdz.equal(wynik.zadania[1].czekaNaScalenie, true);
});

testuj('złośliwie duży rejestr nie wyczerpuje pamięci ani nie blokuje Huba na długo', async () => {
  const repo = await repozytorium();
  await mkdir(join(repo, 'zadania'));
  const historia = Array.from({ length: 3000 }, () => ({ czas: '2026-12-31T12:00:00Z', zdarzenie: 'x' }));
  // Każda ścieżka koliduje z każdą, a historia wraca z 200 gałęzi.
  for (let i = 10; i < 20; i += 1) await writeFile(join(repo, 'zadania', `CP-${i}.json`), JSON.stringify(zadanie(`CP-${i}`, { historia, zakres: Array.from({ length: 100 }, (_, n) => `${'x/'.repeat(n + 1)}**`) })));
  git(repo, 'add', '.');
  git(repo, 'commit', '-m', 'duzy');
  const commit = git(repo, 'rev-parse', 'HEAD').trim();
  execFileSync('git', ['-C', repo, 'update-ref', '--stdin'], { input: Array.from({ length: 199 }, (_, i) => `create refs/heads/g${i} ${commit}\n`).join('') });
  let poprzednio = performance.now();
  let najdluzej = 0;
  const zegar = setInterval(() => { const teraz = performance.now(); najdluzej = Math.max(najdluzej, teraz - poprzednio); poprzednio = teraz; }, 5);
  const wynik = await odczytajZadaniaAgentow({ sciezka: repo });
  clearInterval(zegar);
  najdluzej = Math.max(najdluzej, performance.now() - poprzednio);
  sprawdz.match(wynik.status === 'ODCZYTANO' ? wynik.uwagi[0] : '', /oraz \d+ dalszych/);
  sprawdz.ok(najdluzej < 5000, `Hub był zablokowany przez ${Math.round(najdluzej)} ms`);
});
