import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, readdir, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { strict as sprawdz } from 'node:assert';
import { after, test as testuj } from 'node:test';
import { odczytajLokalneRepozytorium, usunDaneLogowania } from './lokalneRepozytorium.ts';

const katalogiTestowe: string[] = [];
after(async () => {
  for (const katalog of katalogiTestowe) await rm(katalog, { recursive: true, force: true });
});

async function nowyKatalog(): Promise<string> {
  const katalog = await mkdtemp(join(tmpdir(), 'hub-git-'));
  katalogiTestowe.push(katalog);
  return katalog;
}

function git(katalog: string, argumenty: string[]): string {
  return execFileSync('git', ['-C', katalog, '-c', 'core.autocrlf=false', '-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false', ...argumenty], { encoding: 'utf8' }).trim();
}

async function repozytoriumZCommitem(): Promise<string> {
  const katalog = await nowyKatalog();
  git(katalog, ['init', '-b', 'main']);
  await writeFile(join(katalog, 'plik.txt'), 'pierwszy\n');
  git(katalog, ['add', 'plik.txt']);
  git(katalog, ['commit', '-m', 'start']);
  return katalog;
}

testuj('czyste repozytorium na gałęzi zwraca gałąź, pełny SHA i zerowe zmiany', async () => {
  const katalog = await repozytoriumZCommitem();
  const wynik = await odczytajLokalneRepozytorium(katalog);
  sprawdz.equal(wynik.status, 'ODCZYTANO');
  if (wynik.status !== 'ODCZYTANO') return;
  sprawdz.equal(wynik.galaz, 'main');
  sprawdz.equal(wynik.commitSha, git(katalog, ['rev-parse', 'HEAD']));
  sprawdz.equal(wynik.zmiany, 0);
  sprawdz.equal(wynik.nieSledzone, 0);
  sprawdz.equal(wynik.upstream, null);
  sprawdz.equal(wynik.zdalnyUrl, null);
  sprawdz.ok(Number.isFinite(Date.parse(wynik.czas)));
});

testuj('zmiana śledzonego pliku i nowy plik są liczone osobno', async () => {
  const katalog = await repozytoriumZCommitem();
  await writeFile(join(katalog, 'plik.txt'), 'zmieniony\n');
  await writeFile(join(katalog, 'nowy.txt'), 'nieśledzony\n');
  const wynik = await odczytajLokalneRepozytorium(katalog);
  if (wynik.status !== 'ODCZYTANO') return sprawdz.fail('Oczekiwano odczytu.');
  sprawdz.equal(wynik.zmiany, 1);
  sprawdz.equal(wynik.nieSledzone, 1);
});

testuj('odłączony HEAD zwraca brak gałęzi, a nie nazwę "HEAD"', async () => {
  const katalog = await repozytoriumZCommitem();
  git(katalog, ['checkout', '--detach']);
  const wynik = await odczytajLokalneRepozytorium(katalog);
  if (wynik.status !== 'ODCZYTANO') return sprawdz.fail('Oczekiwano odczytu.');
  sprawdz.equal(wynik.galaz, null);
});

testuj('repozytorium bez commitów zwraca brak SHA zamiast błędu', async () => {
  const katalog = await nowyKatalog();
  git(katalog, ['init', '-b', 'main']);
  const wynik = await odczytajLokalneRepozytorium(katalog);
  if (wynik.status !== 'ODCZYTANO') return sprawdz.fail('Oczekiwano odczytu.');
  sprawdz.equal(wynik.commitSha, null);
});

testuj('przesunięcie względem lokalnej referencji origin liczy commity do wysłania', async () => {
  const katalog = await repozytoriumZCommitem();
  const zdalne = await nowyKatalog();
  git(zdalne, ['init', '--bare', '-b', 'main']);
  git(katalog, ['remote', 'add', 'origin', zdalne]);
  git(katalog, ['push', '-u', 'origin', 'main']);
  await writeFile(join(katalog, 'drugi.txt'), 'nowy commit\n');
  git(katalog, ['add', 'drugi.txt']);
  git(katalog, ['commit', '-m', 'drugi']);
  const wynik = await odczytajLokalneRepozytorium(katalog);
  if (wynik.status !== 'ODCZYTANO') return sprawdz.fail('Oczekiwano odczytu.');
  sprawdz.equal(wynik.upstream, 'origin/main');
  sprawdz.equal(wynik.doPrzodu, 1);
  sprawdz.equal(wynik.zaZdalnym, 0);
  sprawdz.equal(wynik.zdalnyUrl, zdalne);
});

testuj('zwykły folder bez Gita zwraca kontrolowany błąd NIE_REPOZYTORIUM', async () => {
  const katalog = await nowyKatalog();
  const wynik = await odczytajLokalneRepozytorium(katalog);
  sprawdz.deepEqual(wynik.status === 'BLAD' ? wynik.kod : null, 'NIE_REPOZYTORIUM');
});

testuj('nieistniejący folder i ścieżka względna dają różne kontrolowane błędy', async () => {
  const brak = join(await nowyKatalog(), 'nie-ma-tu-nic');
  const brakWynik = await odczytajLokalneRepozytorium(brak);
  sprawdz.deepEqual(brakWynik.status === 'BLAD' ? brakWynik.kod : null, 'NIE_ISTNIEJE');
  const wzgledny = await odczytajLokalneRepozytorium('katalog/wzgledny');
  sprawdz.deepEqual(wzgledny.status === 'BLAD' ? wzgledny.kod : null, 'NIEPOPRAWNA_SCIEZKA');
  const nietekst = await odczytajLokalneRepozytorium(42);
  sprawdz.deepEqual(nietekst.status === 'BLAD' ? nietekst.kod : null, 'NIEPOPRAWNA_SCIEZKA');
});

testuj('plik zamiast folderu nie jest odczytywany jako repozytorium', async () => {
  const katalog = await nowyKatalog();
  const plik = join(katalog, 'zwykly.txt');
  await writeFile(plik, 'x');
  const wynik = await odczytajLokalneRepozytorium(plik);
  sprawdz.deepEqual(wynik.status === 'BLAD' ? wynik.kod : null, 'NIE_ISTNIEJE');
});

testuj('odczyt nie uruchamia programów wskazanych w konfiguracji czytanego repozytorium', async () => {
  const katalog = await repozytoriumZCommitem();
  const znaczniki = (await nowyKatalog()).replace(/\\/g, '/');
  const polecenie = (nazwa: string) => `sh -c 'echo x > "${znaczniki}/${nazwa}"; cat'`;
  await writeFile(join(katalog, '.gitattributes'), '*.txt filter=proba\n');
  git(katalog, ['config', 'filter.proba.clean', polecenie('filtr')]);
  git(katalog, ['config', 'core.fsmonitor', `sh -c 'echo x > "${znaczniki}/monitor"'`]);
  // Ta sama długość, inna treść i czas: git musi przeliczyć plik, więc użyłby filtra.
  await writeFile(join(katalog, 'plik.txt'), 'drugiXXX\n');
  await utimes(join(katalog, 'plik.txt'), new Date(2000, 0, 1), new Date(2000, 0, 1));
  const wynik = await odczytajLokalneRepozytorium(katalog);
  sprawdz.equal(wynik.status, 'ODCZYTANO');
  sprawdz.deepEqual(await readdir(znaczniki), []);
});

testuj('dane logowania w adresie origin nie trafiają do odpowiedzi', async () => {
  const katalog = await repozytoriumZCommitem();
  git(katalog, ['remote', 'add', 'origin', 'https://uzytkownik:sekret@example.invalid/repo.git']);
  const wynik = await odczytajLokalneRepozytorium(katalog);
  if (wynik.status !== 'ODCZYTANO') return sprawdz.fail('Oczekiwano odczytu.');
  sprawdz.equal(wynik.zdalnyUrl, 'https://example.invalid/repo.git');
  sprawdz.equal(usunDaneLogowania('git@github.com:owner/repo.git'), 'git@github.com:owner/repo.git');
});

testuj('podfolder repozytorium zwraca korzeń roboczej kopii', async () => {
  const katalog = await repozytoriumZCommitem();
  const podfolder = join(katalog, 'dokumenty');
  await mkdir(podfolder);
  const wynik = await odczytajLokalneRepozytorium(podfolder);
  if (wynik.status !== 'ODCZYTANO') return sprawdz.fail('Oczekiwano odczytu.');
  sprawdz.equal(wynik.sciezka.replace(/\\/g, '/').toLowerCase(), katalog.replace(/\\/g, '/').toLowerCase());
});
