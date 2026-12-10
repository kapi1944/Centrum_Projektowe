import { describe, expect, it } from 'vitest';
import { ocenBramkiEtapu, skrotPlanu, sprawdzPlan, type DowodKontroli, type PlanWykonawczy, type StanDlaBramek } from './bramkiEtapu';

const sha1 = 'a'.repeat(40);
const sha2 = 'b'.repeat(40);
const baza = 'c'.repeat(40);
const czas = '2026-11-29T10:00:00.000Z';
const pozniej = '2026-11-29T11:00:00.000Z';
const plan = (): PlanWykonawczy => ({ id: 'plan1', rewizja: 1, repozytoriumId: 'repo1', bazowySha: baza, cel: 'Cel',
  etapy: [
    { id: 'e1', nazwa: 'Pierwszy', zalezyOd: [], dozwolonePliki: ['apps/web/src/a.ts'], kryteriaOdbioru: ['K1', 'K2'], wymaganeKontrole: ['lint', 'test'] },
    { id: 'e2', nazwa: 'Drugi', zalezyOd: ['e1'], dozwolonePliki: ['docs/'], kryteriaOdbioru: ['K3'], wymaganeKontrole: ['test'] },
  ] });
const dowod = (kontrola: string, wynik: DowodKontroli['wynik'] = 'SUKCES', sha = sha1, czasDowodu = czas): DowodKontroli =>
  ({ kontrola, wynik, sha, czas: czasDowodu, zrodlo: 'WPIS_RECZNY', opis: 'Wpis testowy' });
async function stan(zmiana: (stan: StanDlaBramek) => void = () => undefined): Promise<StanDlaBramek> {
  const p = plan();
  const wynik: StanDlaBramek = { plan: p, aktualnySkrotPlanu: await skrotPlanu(p), etapId: 'e1', aktualnaBazaSha: baza, aktualnySha: sha1, etapyUkonczone: [],
    zgoda: { planId: 'plan1', rewizja: 1, skrotTresci: await skrotPlanu(p), zatwierdzil: 'UZYTKOWNIK', czas },
    dowody: [dowod('lint'), dowod('test')],
    odbior: { etapId: 'e1', sha: sha1, zatwierdzil: 'UZYTKOWNIK', czas, potwierdzoneKryteria: ['K1', 'K2'], uwagi: '' },
    zgodyPublikacji: [{ etapId: 'e1', operacja: 'PUSH', sha: sha1, zatwierdzil: 'UZYTKOWNIK', czas }], zadanaOperacja: 'PUSH' };
  zmiana(wynik);
  return wynik;
}
const wyniki = (s: StanDlaBramek) => Object.fromEntries(ocenBramkiEtapu(s).map((o) => [o.bramka, o.wynik]));

describe('Bramki etapu (A4)', () => {
  it('komplet zgód i dowodów dla właściwego SHA daje PASS we wszystkich bramkach', async () => {
    expect(wyniki(await stan())).toEqual({ ZAKRES: 'PASS', JAKOSC: 'PASS', ODBIOR: 'PASS', PUBLIKACJA: 'PASS' });
  });
  it('brak zgody na plan blokuje całą ścieżkę', async () => {
    const s = await stan((x) => { delete x.zgoda; });
    expect(wyniki(s)).toEqual({ ZAKRES: 'BLOCKED', JAKOSC: 'BLOCKED', ODBIOR: 'BLOCKED', PUBLIKACJA: 'BLOCKED' });
  });
  it.each([
    ['zmieniona treść planu po zatwierdzeniu', (x: StanDlaBramek) => { x.plan.cel = 'Inny cel'; x.aktualnySkrotPlanu = 'inny'; }],
    ['inna rewizja planu', (x: StanDlaBramek) => { x.plan.rewizja = 2; }],
    ['zgoda nie od użytkownika', (x: StanDlaBramek) => { (x.zgoda as unknown as { zatwierdzil: string }).zatwierdzil = 'AGENT'; }],
    ['inny bazowy SHA repozytorium', (x: StanDlaBramek) => { x.aktualnaBazaSha = sha2; }],
    ['etap spoza planu', (x: StanDlaBramek) => { x.etapId = 'nieznany'; }],
  ])('bramka Zakres: FAIL — %s', async (_, zmiana) => {
    expect(wyniki(await stan(zmiana)).ZAKRES).toBe('FAIL');
  });
  it('nieukończona zależność etapu daje BLOCKED, a ukończona PASS', async () => {
    expect(wyniki(await stan((x) => { x.etapId = 'e2'; })).ZAKRES).toBe('BLOCKED');
    expect(wyniki(await stan((x) => { x.etapId = 'e2'; x.etapyUkonczone = ['e1']; })).ZAKRES).toBe('PASS');
  });
  it('walidator planu wykrywa cykl, brakującą i własną zależność, duplikaty oraz niebezpieczne ścieżki', () => {
    const cykl = plan(); cykl.etapy[0]!.zalezyOd = ['e2'];
    expect(sprawdzPlan(cykl)).toContain('Zależności etapów tworzą cykl.');
    const brak = plan(); brak.etapy[1]!.zalezyOd = ['x'];
    expect(sprawdzPlan(brak).join()).toContain('nieistniejącego etapu x');
    const wlasna = plan(); wlasna.etapy[0]!.zalezyOd = ['e1'];
    expect(sprawdzPlan(wlasna).join()).toContain('samego siebie');
    const duplikat = plan(); duplikat.etapy[1]!.id = 'e1'; duplikat.etapy[1]!.zalezyOd = [];
    expect(sprawdzPlan(duplikat).join()).toContain('Powtórzony identyfikator');
    for (const sciezka of ['../poza.ts', '/etc/passwd', 'C:\\Windows\\x', 'a/../../b', ' ']) {
      const zla = plan(); zla.etapy[0]!.dozwolonePliki = [sciezka];
      expect(sprawdzPlan(zla).join()).toContain('niedozwolona ścieżka');
    }
    const pusty = plan(); pusty.etapy[0]!.kryteriaOdbioru = []; pusty.etapy[0]!.wymaganeKontrole = []; pusty.bazowySha = 'xyz';
    expect(sprawdzPlan(pusty).length).toBeGreaterThanOrEqual(3);
    expect(sprawdzPlan(plan())).toEqual([]);
  });
  it('niepoprawny plan daje FAIL bramki Zakres', async () => {
    const s = await stan((x) => { x.plan.etapy[0]!.zalezyOd = ['e2']; });
    expect(wyniki(s)).toMatchObject({ ZAKRES: 'FAIL', JAKOSC: 'BLOCKED' });
  });
  it.each([
    ['brak dowodu', (x: StanDlaBramek) => { x.dowody = [dowod('lint')]; }, 'BLOCKED'],
    ['dowody dla starego SHA', (x: StanDlaBramek) => { x.dowody = [dowod('lint', 'SUKCES', sha2), dowod('test', 'SUKCES', sha2)]; }, 'BLOCKED'],
    ['porażka testu', (x: StanDlaBramek) => { x.dowody = [dowod('lint'), dowod('test', 'PORAZKA')]; }, 'FAIL'],
    ['anulowane uruchomienie', (x: StanDlaBramek) => { x.dowody = [dowod('lint'), dowod('test', 'ANULOWANO')]; }, 'BLOCKED'],
    ['pominięta kontrola', (x: StanDlaBramek) => { x.dowody = [dowod('lint'), dowod('test', 'POMINIETO')]; }, 'BLOCKED'],
    ['brak wyniku', (x: StanDlaBramek) => { x.dowody = [dowod('lint'), dowod('test', 'BRAK_WYNIKU')]; }, 'BLOCKED'],
    ['wcześniejsza porażka i późniejszy sukces', (x: StanDlaBramek) => { x.dowody = [dowod('lint'), dowod('test', 'PORAZKA', sha1, czas), dowod('test', 'SUKCES', sha1, pozniej)]; }, 'PASS'],
    ['wcześniejszy sukces i późniejsza porażka', (x: StanDlaBramek) => { x.dowody = [dowod('lint'), dowod('test', 'SUKCES', sha1, czas), dowod('test', 'PORAZKA', sha1, pozniej)]; }, 'FAIL'],
    ['dowód z nieczytelnym czasem', (x: StanDlaBramek) => { x.dowody = [dowod('lint'), dowod('test', 'SUKCES', sha1, 'wczoraj')]; }, 'BLOCKED'],
  ])('bramka Jakość: %s → %s', async (_, zmiana, oczekiwany) => {
    expect(wyniki(await stan(zmiana)).JAKOSC).toBe(oczekiwany);
  });
  it.each([
    ['brak odbioru', (x: StanDlaBramek) => { delete x.odbior; }, 'BLOCKED'],
    ['odbiór dla innego SHA', (x: StanDlaBramek) => { x.odbior!.sha = sha2; }, 'BLOCKED'],
    ['niepotwierdzone kryterium', (x: StanDlaBramek) => { x.odbior!.potwierdzoneKryteria = ['K1']; }, 'BLOCKED'],
    ['odbiór nie od użytkownika', (x: StanDlaBramek) => { (x.odbior as unknown as { zatwierdzil: string }).zatwierdzil = 'AGENT'; }, 'FAIL'],
    ['odbiór innego etapu', (x: StanDlaBramek) => { x.odbior!.etapId = 'e2'; }, 'BLOCKED'],
  ])('bramka Odbiór: %s → %s', async (_, zmiana, oczekiwany) => {
    expect(wyniki(await stan(zmiana)).ODBIOR).toBe(oczekiwany);
  });
  it('sam sukces CI bez odbioru użytkownika nie przechodzi bramki Odbiór', async () => {
    const s = await stan((x) => { delete x.odbior; x.dowody = x.dowody.map((d) => ({ ...d, zrodlo: 'GITHUB_ACTIONS' as const })); });
    expect(wyniki(s)).toMatchObject({ JAKOSC: 'PASS', ODBIOR: 'BLOCKED', PUBLIKACJA: 'BLOCKED' });
  });
  it.each([
    ['nie wskazano operacji', (x: StanDlaBramek) => { delete x.zadanaOperacja; }, 'BLOCKED'],
    ['brak zgody na publikację', (x: StanDlaBramek) => { x.zgodyPublikacji = []; }, 'BLOCKED'],
    ['zgoda na inną operację', (x: StanDlaBramek) => { x.zadanaOperacja = 'MERGE'; }, 'BLOCKED'],
    ['zgoda dla innego SHA', (x: StanDlaBramek) => { x.zgodyPublikacji[0]!.sha = sha2; }, 'BLOCKED'],
    ['zgoda nie od użytkownika', (x: StanDlaBramek) => { (x.zgodyPublikacji[0] as unknown as { zatwierdzil: string }).zatwierdzil = 'AGENT'; }, 'FAIL'],
  ])('bramka Publikacja: %s → %s', async (_, zmiana, oczekiwany) => {
    expect(wyniki(await stan(zmiana)).PUBLIKACJA).toBe(oczekiwany);
  });
  it('porównuje SHA bez względu na wielkość liter i spacje', async () => {
    const s = await stan((x) => { x.aktualnySha = ` ${sha1.toUpperCase()} `; });
    expect(wyniki(s).JAKOSC).toBe('PASS');
  });
  it('skrót planu jest deterministyczny, niezależny od kolejności kluczy i zmienia się z treścią', async () => {
    const a = plan();
    const b: PlanWykonawczy = JSON.parse(JSON.stringify({ etapy: a.etapy, cel: a.cel, bazowySha: a.bazowySha, repozytoriumId: a.repozytoriumId, rewizja: a.rewizja, id: a.id }));
    expect(await skrotPlanu(a)).toBe(await skrotPlanu(b));
    expect(await skrotPlanu(a)).toMatch(/^[0-9a-f]{64}$/);
    b.etapy[0]!.dozwolonePliki.push('inny.ts');
    expect(await skrotPlanu(a)).not.toBe(await skrotPlanu(b));
  });
  it('ocena nie zmienia danych wejściowych', async () => {
    const s = await stan(); const przed = JSON.stringify(s);
    ocenBramkiEtapu(s);
    expect(JSON.stringify(s)).toBe(przed);
  });
});
