import { uporzadkuj } from './kopieZapasowe';

// Bramki etapu (Stage Gates, A4): czysta, deterministyczna ocena bez zapisu, sieci i wykonawcy.
// Zgodę i odbiór nadaje wyłącznie użytkownik; agent ani wynik CI ich nie zastępuje.

export const bramkiEtapu = { ZAKRES: 'Zakres', JAKOSC: 'Jakość', ODBIOR: 'Odbiór', PUBLIKACJA: 'Publikacja' } as const;
export type IdBramki = keyof typeof bramkiEtapu;
export type WynikBramki = 'PASS' | 'FAIL' | 'BLOCKED';
export const operacjePublikacji = { PUSH: 'Push', PR: 'Pull request', MERGE: 'Merge', DEPLOY: 'Wdrożenie' } as const;
export type OperacjaPublikacji = keyof typeof operacjePublikacji;
export const wynikiKontroli = { SUKCES: 'Sukces', PORAZKA: 'Porażka', ANULOWANO: 'Anulowano', POMINIETO: 'Pominięto', BRAK_WYNIKU: 'Brak wyniku' } as const;

export interface EtapPlanu {
  id: string; nazwa: string; zalezyOd: string[]; dozwolonePliki: string[]; kryteriaOdbioru: string[]; wymaganeKontrole: string[];
}
export interface PlanWykonawczy { id: string; rewizja: number; repozytoriumId: string; bazowySha: string; cel: string; etapy: EtapPlanu[] }
export interface ZgodaNaPlan { planId: string; rewizja: number; skrotTresci: string; zatwierdzil: 'UZYTKOWNIK'; czas: string }
export interface DowodKontroli {
  kontrola: string; wynik: keyof typeof wynikiKontroli; sha: string; czas: string; zrodlo: 'WPIS_RECZNY' | 'GITHUB_ACTIONS'; opis: string;
}
export interface OdbiorEtapu { etapId: string; sha: string; zatwierdzil: 'UZYTKOWNIK'; czas: string; potwierdzoneKryteria: string[]; uwagi: string }
export interface ZgodaPublikacji { etapId: string; operacja: OperacjaPublikacji; sha: string; zatwierdzil: 'UZYTKOWNIK'; czas: string }
export interface StanDlaBramek {
  plan: PlanWykonawczy; aktualnySkrotPlanu: string; zgoda?: ZgodaNaPlan; etapId: string;
  aktualnaBazaSha: string; aktualnySha: string; etapyUkonczone: string[];
  dowody: DowodKontroli[]; odbior?: OdbiorEtapu; zgodyPublikacji: ZgodaPublikacji[]; zadanaOperacja?: OperacjaPublikacji;
}
export interface OcenaBramki { bramka: IdBramki; wynik: WynikBramki; powody: string[] }

const sha = (wartosc: string) => wartosc.trim().toLowerCase();
const wzorSha = /^[0-9a-f]{7,40}$/;

export function sprawdzPlan(plan: PlanWykonawczy): string[] {
  const bledy: string[] = [];
  if (!plan.id.trim()) bledy.push('Plan nie ma identyfikatora.');
  if (!Number.isSafeInteger(plan.rewizja) || plan.rewizja < 1) bledy.push('Rewizja planu musi być dodatnią liczbą całkowitą.');
  if (!plan.repozytoriumId.trim()) bledy.push('Plan nie wskazuje repozytorium.');
  if (!wzorSha.test(sha(plan.bazowySha))) bledy.push('Bazowy SHA musi mieć 7–40 znaków szesnastkowych.');
  if (!plan.cel.trim()) bledy.push('Plan nie ma celu.');
  if (!plan.etapy.length) bledy.push('Plan nie ma etapów.');
  const identyfikatory = new Set<string>();
  for (const etap of plan.etapy) {
    if (!etap.id.trim()) bledy.push('Etap bez identyfikatora.');
    if (identyfikatory.has(etap.id)) bledy.push(`Powtórzony identyfikator etapu: ${etap.id}.`);
    identyfikatory.add(etap.id);
    if (!etap.kryteriaOdbioru.length) bledy.push(`Etap ${etap.id} nie ma kryteriów odbioru.`);
    if (!etap.wymaganeKontrole.length) bledy.push(`Etap ${etap.id} nie wymaga żadnej kontroli.`);
    if (!etap.dozwolonePliki.length) bledy.push(`Etap ${etap.id} nie ma zakresu dozwolonych plików.`);
    for (const sciezka of etap.dozwolonePliki) {
      if (!sciezka.trim() || /^([a-z]:)?[\\/]/i.test(sciezka) || sciezka.split(/[\\/]/).includes('..')) bledy.push(`Etap ${etap.id}: niedozwolona ścieżka „${sciezka}”.`);
    }
  }
  for (const etap of plan.etapy) for (const zaleznosc of etap.zalezyOd) {
    if (zaleznosc === etap.id) bledy.push(`Etap ${etap.id} zależy od samego siebie.`);
    else if (!identyfikatory.has(zaleznosc)) bledy.push(`Etap ${etap.id} zależy od nieistniejącego etapu ${zaleznosc}.`);
  }
  if (!bledy.length && maCykl(plan.etapy)) bledy.push('Zależności etapów tworzą cykl.');
  return bledy;
}

function maCykl(etapy: EtapPlanu[]): boolean {
  const stan = new Map<string, 'w-toku' | 'gotowy'>();
  const mapa = new Map(etapy.map((etap) => [etap.id, etap]));
  const odwiedz = (id: string): boolean => {
    if (stan.get(id) === 'gotowy') return false;
    if (stan.get(id) === 'w-toku') return true;
    stan.set(id, 'w-toku');
    if (mapa.get(id)!.zalezyOd.some(odwiedz)) return true;
    stan.set(id, 'gotowy');
    return false;
  };
  return etapy.some((etap) => odwiedz(etap.id));
}

// Skrót kanonicznej treści planu (SHA-256 z uporządkowanego JSON); wiąże zgodę z dokładną treścią.
export async function skrotPlanu(plan: PlanWykonawczy): Promise<string> {
  const bajty = new TextEncoder().encode(JSON.stringify(uporzadkuj(plan)));
  const skrot = await crypto.subtle.digest('SHA-256', bajty);
  return [...new Uint8Array(skrot)].map((bajt) => bajt.toString(16).padStart(2, '0')).join('');
}

const wynikZPowodow = (powody: { wynik: 'FAIL' | 'BLOCKED'; tekst: string }[]): Pick<OcenaBramki, 'wynik' | 'powody'> => ({
  wynik: powody.some((powod) => powod.wynik === 'FAIL') ? 'FAIL' : powody.length ? 'BLOCKED' : 'PASS',
  powody: powody.map((powod) => powod.tekst),
});

function ocenZakres(stan: StanDlaBramek): OcenaBramki {
  const powody: { wynik: 'FAIL' | 'BLOCKED'; tekst: string }[] = [];
  const bledyPlanu = sprawdzPlan(stan.plan);
  const etap = stan.plan.etapy.find((rekord) => rekord.id === stan.etapId);
  if (bledyPlanu.length) powody.push(...bledyPlanu.map((tekst) => ({ wynik: 'FAIL' as const, tekst: `Plan niepoprawny: ${tekst}` })));
  if (!etap) powody.push({ wynik: 'FAIL', tekst: `Etap ${stan.etapId} nie należy do planu.` });
  if (!stan.zgoda) powody.push({ wynik: 'BLOCKED', tekst: 'Brak zgody użytkownika na plan.' });
  else {
    if (stan.zgoda.zatwierdzil !== 'UZYTKOWNIK') powody.push({ wynik: 'FAIL', tekst: 'Zgodę może nadać tylko użytkownik.' });
    if (stan.zgoda.planId !== stan.plan.id || stan.zgoda.rewizja !== stan.plan.rewizja) powody.push({ wynik: 'FAIL', tekst: 'Zgoda dotyczy innej rewizji planu.' });
    else if (stan.zgoda.skrotTresci !== stan.aktualnySkrotPlanu) powody.push({ wynik: 'FAIL', tekst: 'Treść planu zmieniła się po zatwierdzeniu; zgoda jest nieważna.' });
  }
  if (sha(stan.aktualnaBazaSha) !== sha(stan.plan.bazowySha)) powody.push({ wynik: 'FAIL', tekst: 'Bazowy SHA repozytorium różni się od bazy planu.' });
  if (etap) for (const zaleznosc of etap.zalezyOd) if (!stan.etapyUkonczone.includes(zaleznosc)) powody.push({ wynik: 'BLOCKED', tekst: `Zależny etap ${zaleznosc} nie jest ukończony.` });
  return { bramka: 'ZAKRES', ...wynikZPowodow(powody) };
}

function ocenJakosc(stan: StanDlaBramek): OcenaBramki {
  const etap = stan.plan.etapy.find((rekord) => rekord.id === stan.etapId);
  const powody: { wynik: 'FAIL' | 'BLOCKED'; tekst: string }[] = [];
  for (const kontrola of etap?.wymaganeKontrole ?? []) {
    const dowodyKontroli = stan.dowody.filter((dowod) => dowod.kontrola === kontrola);
    const dlaSha = dowodyKontroli.filter((dowod) => sha(dowod.sha) === sha(stan.aktualnySha) && Number.isFinite(Date.parse(dowod.czas)));
    if (!dlaSha.length) {
      powody.push({ wynik: 'BLOCKED', tekst: dowodyKontroli.length ? `Kontrola ${kontrola}: dowody dotyczą innego SHA (nieaktualne).` : `Kontrola ${kontrola}: brak dowodu.` });
      continue;
    }
    const najnowszy = [...dlaSha].sort((lewy, prawy) => Date.parse(prawy.czas) - Date.parse(lewy.czas))[0]!;
    if (najnowszy.wynik === 'PORAZKA') powody.push({ wynik: 'FAIL', tekst: `Kontrola ${kontrola}: porażka.` });
    else if (najnowszy.wynik !== 'SUKCES') powody.push({ wynik: 'BLOCKED', tekst: `Kontrola ${kontrola}: wynik „${wynikiKontroli[najnowszy.wynik]}” nie spełnia bramki.` });
  }
  return { bramka: 'JAKOSC', ...wynikZPowodow(powody) };
}

function ocenOdbior(stan: StanDlaBramek): OcenaBramki {
  const etap = stan.plan.etapy.find((rekord) => rekord.id === stan.etapId);
  const powody: { wynik: 'FAIL' | 'BLOCKED'; tekst: string }[] = [];
  const odbior = stan.odbior;
  if (!odbior || odbior.etapId !== stan.etapId) powody.push({ wynik: 'BLOCKED', tekst: 'Brak odbioru etapu przez użytkownika.' });
  else {
    if (odbior.zatwierdzil !== 'UZYTKOWNIK') powody.push({ wynik: 'FAIL', tekst: 'Odbioru może dokonać tylko użytkownik.' });
    if (sha(odbior.sha) !== sha(stan.aktualnySha)) powody.push({ wynik: 'BLOCKED', tekst: 'Odbiór dotyczy innego SHA (nieaktualny).' });
    const brakujace = (etap?.kryteriaOdbioru ?? []).filter((kryterium) => !odbior.potwierdzoneKryteria.includes(kryterium));
    if (brakujace.length) powody.push({ wynik: 'BLOCKED', tekst: `Niepotwierdzone kryteria odbioru: ${brakujace.join('; ')}.` });
  }
  return { bramka: 'ODBIOR', ...wynikZPowodow(powody) };
}

function ocenPublikacje(stan: StanDlaBramek): OcenaBramki {
  const powody: { wynik: 'FAIL' | 'BLOCKED'; tekst: string }[] = [];
  if (!stan.zadanaOperacja) powody.push({ wynik: 'BLOCKED', tekst: 'Publikacja domyślnie zablokowana: nie wskazano operacji.' });
  else {
    const zgoda = stan.zgodyPublikacji.find((rekord) => rekord.etapId === stan.etapId && rekord.operacja === stan.zadanaOperacja);
    if (!zgoda) powody.push({ wynik: 'BLOCKED', tekst: `Brak odrębnej zgody użytkownika na: ${operacjePublikacji[stan.zadanaOperacja]}.` });
    else {
      if (zgoda.zatwierdzil !== 'UZYTKOWNIK') powody.push({ wynik: 'FAIL', tekst: 'Zgodę na publikację może nadać tylko użytkownik.' });
      if (sha(zgoda.sha) !== sha(stan.aktualnySha)) powody.push({ wynik: 'BLOCKED', tekst: 'Zgoda na publikację dotyczy innego SHA (nieaktualna).' });
    }
  }
  return { bramka: 'PUBLIKACJA', ...wynikZPowodow(powody) };
}

// Bramki są łańcuchem: kolejna jest BLOCKED, dopóki poprzednia nie ma PASS. Ocena nie zmienia żadnych danych.
export function ocenBramkiEtapu(stan: StanDlaBramek): OcenaBramki[] {
  const oceny: OcenaBramki[] = [];
  const kolejne: [IdBramki, (stan: StanDlaBramek) => OcenaBramki][] = [['ZAKRES', ocenZakres], ['JAKOSC', ocenJakosc], ['ODBIOR', ocenOdbior], ['PUBLIKACJA', ocenPublikacje]];
  for (const [bramka, ocen] of kolejne) {
    const poprzednia = oceny.at(-1);
    oceny.push(poprzednia && poprzednia.wynik !== 'PASS'
      ? { bramka, wynik: 'BLOCKED', powody: [`Wymaga bramki ${bramkiEtapu[poprzednia.bramka]} ze statusem PASS.`] }
      : ocen(stan));
  }
  return oceny;
}
