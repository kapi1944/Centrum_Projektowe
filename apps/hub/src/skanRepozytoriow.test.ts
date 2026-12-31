import { execFileSync } from 'node:child_process';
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

testuj('odrzuca brak katalogów i ścieżki względne', async () => {
  for (const katalogi of [undefined, [], ['wzgledny'], [5], Array(11).fill(tmpdir())]) sprawdz.equal((await skanujKatalogi({ katalogi })).status, 'BLAD');
});
