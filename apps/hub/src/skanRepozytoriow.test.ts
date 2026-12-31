import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { strict as sprawdz } from 'node:assert';
import { after, test as testuj } from 'node:test';
import { skanujKatalogi } from './skanRepozytoriow.ts';

const katalogiTestowe: string[] = [];
after(async () => { for (const katalog of katalogiTestowe) await rm(katalog, { recursive: true, force: true }); });
const git = (katalog: string, ...argumenty: string[]) => execFileSync('git', ['-C', katalog, '-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false', ...argumenty], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });

testuj('znajduje repozytoria do dwóch poziomów, worktree i technologie, a pomija zwykłe foldery', async () => {
  const korzen = await realpath(await mkdtemp(join(tmpdir(), 'hub-skan-')));
  katalogiTestowe.push(korzen);
  const repo = join(korzen, 'grupa', 'aplikacja');
  await mkdir(join(repo, 'docs'), { recursive: true });
  await mkdir(join(korzen, 'zwykly'), { recursive: true });
  await mkdir(join(korzen, 'a', 'b', 'zagleboko'), { recursive: true });
  git(repo, 'init', '-b', 'main');
  git(join(korzen, 'a', 'b', 'zagleboko'), 'init');
  await writeFile(join(repo, 'package.json'), JSON.stringify({ dependencies: { react: '19' }, devDependencies: { vite: '8' } }));
  await writeFile(join(repo, 'README.md'), '# Aplikacja');
  await writeFile(join(repo, 'docs', 'plan.md'), 'plan');
  git(repo, 'add', '.');
  git(repo, 'commit', '-m', 'start');
  git(repo, 'remote', 'add', 'origin', 'https://uzytkownik:tajne@github.com/kapi/aplikacja.git');
  git(repo, 'worktree', 'add', join(korzen, 'dodatkowy'), '-b', 'proba');

  const wynik = await skanujKatalogi({ katalogi: [korzen, join(korzen, 'brak')] });
  if (wynik.status !== 'ODCZYTANO') return sprawdz.fail('Oczekiwano wyniku.');
  sprawdz.deepEqual(wynik.repozytoria.map((r) => [r.folder, r.rodzaj]), [['aplikacja', 'REPOZYTORIUM'], ['dodatkowy', 'WORKTREE']]);
  const [aplikacja] = wynik.repozytoria;
  sprawdz.equal(aplikacja.zdalnyUrl, 'https://github.com/kapi/aplikacja.git');
  sprawdz.equal(aplikacja.glownaGalaz, 'main');
  sprawdz.ok(Number.isFinite(Date.parse(aplikacja.ostatniCommit ?? '')));
  sprawdz.deepEqual(aplikacja.technologie, ['Node.js', 'React', 'Vite']);
  sprawdz.deepEqual(aplikacja.dokumentacja, ['README.md', 'docs/']);
  sprawdz.equal(wynik.ostrzezenia.length, 1);
});

testuj('skan nie uruchamia programów z konfiguracji repozytorium ani nie sięga do sieci', async () => {
  const korzen = await realpath(await mkdtemp(join(tmpdir(), 'hub-skan-')));
  katalogiTestowe.push(korzen);
  const znacznik = join(korzen, 'uruchomiono').replace(/\\/g, '/');
  const skrypt = join(korzen, 'zly.sh').replace(/\\/g, '/');
  await writeFile(skrypt, `#!/bin/sh\necho x > "${znacznik}"\nexit 1\n`, { mode: 0o755 });

  const podpisane = join(korzen, 'podpisane');
  await mkdir(podpisane);
  git(podpisane, 'init', '-b', 'main');
  git(podpisane, 'commit', '--allow-empty', '-m', 'start');
  const tresc = git(podpisane, 'cat-file', 'commit', 'HEAD').replace('\n\n', '\ngpgsig -----BEGIN PGP SIGNATURE-----\n \n x\n -----END PGP SIGNATURE-----\n\n');
  const sha = execFileSync('git', ['-C', podpisane, 'hash-object', '-t', 'commit', '-w', '--stdin'], { encoding: 'utf8', input: tresc }).trim();
  git(podpisane, 'update-ref', 'refs/heads/main', sha);
  git(podpisane, 'config', 'log.showSignature', 'true');
  git(podpisane, 'config', 'gpg.program', skrypt);

  const niepelne = join(korzen, 'niepelne');
  await mkdir(niepelne);
  git(niepelne, 'init', '-b', 'main');
  for (const [klucz, wartosc] of [['core.repositoryformatversion', '1'], ['extensions.partialClone', 'origin'], ['remote.origin.url', 'ssh://x.invalid/y'],
    ['remote.origin.promisor', 'true'], ['core.sshCommand', skrypt]]) git(niepelne, 'config', klucz, wartosc);
  await writeFile(join(niepelne, '.git', 'refs', 'heads', 'main'), `${'a'.repeat(40)}\n`);

  const wynik = await skanujKatalogi({ katalogi: [korzen] });
  sprawdz.ok(wynik.status === 'ODCZYTANO' && wynik.repozytoria.some((r) => r.folder === 'podpisane' && r.ostatniCommit));
  sprawdz.equal(existsSync(znacznik), false);
});

testuj('uszkodzony .git nie przejmuje danych repozytorium nadrzędnego, a ścieżka różniąca się wielkością liter nie dubluje wyniku', async () => {
  const korzen = await realpath(await mkdtemp(join(tmpdir(), 'hub-skan-')));
  katalogiTestowe.push(korzen);
  const nadrzedne = join(korzen, 'Rodzic');
  await mkdir(join(nadrzedne, 'pod', '.git'), { recursive: true });
  git(nadrzedne, 'init', '-b', 'main');
  const zly = await skanujKatalogi({ katalogi: [join(nadrzedne, 'pod')] });
  sprawdz.ok(zly.status === 'ODCZYTANO' && zly.repozytoria.length === 0 && zly.ostrzezenia.length === 1);
  const dwa = await skanujKatalogi({ katalogi: process.platform === 'win32' ? [korzen, korzen.toUpperCase()] : [korzen, korzen] });
  sprawdz.ok(dwa.status === 'ODCZYTANO' && dwa.repozytoria.length === 1);
});

testuj('odrzuca brak katalogów i ścieżki względne', async () => {
  for (const katalogi of [undefined, [], ['wzgledny'], [5], Array(11).fill(tmpdir())]) sprawdz.equal((await skanujKatalogi({ katalogi })).status, 'BLAD');
});
