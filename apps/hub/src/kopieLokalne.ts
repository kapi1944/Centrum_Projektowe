import { createHash, randomUUID } from 'node:crypto';
import { mkdir, open, readdir, readFile, rename, rm, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type { ListaKopiiLokalnych, OpisKopiiLokalnej, WynikKopiiLokalnej } from '@centrum-projektowe/contracts';

// Nazwa zawiera czas UTC i skrót danych; tylko pliki o tej nazwie Hub czyta i porządkuje.
const wzorNazwy = /^centrum-(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})-(\d{3})Z-([a-f0-9]{16})\.json$/;
const liczbaNajnowszych = 20;
const oknoPelne = 48 * 60 * 60 * 1000;
const limitOkna = 200;
const limitRozmiaruOkna = 500 * 1024 * 1024;
const liczbaDni = 30;
const liczbaPrzedSpadkiem = 10;
const progSpadku = 0.7;

export function domyslnyKatalogKopii(): string {
  return process.env.CENTRUM_KATALOG_KOPII?.trim() || join(homedir(), 'CentrumProjektowe', 'kopie');
}

function czasZNazwy(nazwa: string): string {
  const [, dzien, godzina, minuta, sekunda, tysieczne] = wzorNazwy.exec(nazwa)!;
  return `${dzien}T${godzina}:${minuta}:${sekunda}.${tysieczne}Z`;
}

function rekord(wartosc: unknown): wartosc is Record<string, unknown> {
  return typeof wartosc === 'object' && wartosc !== null && !Array.isArray(wartosc);
}

// Zostają: 20 najnowszych, wszystkie z ostatnich 48 godzin (do 200 i do 500 MB), ostatnia z każdego z 30 dni z kopiami, ostatnia z każdego
// miesiąca oraz 10 ostatnich kopii sprzed nagłego zmniejszenia danych, czyli stan sprzed możliwej utraty.
export function wybierzDoUsuniecia(pliki: Pick<OpisKopiiLokalnej, 'nazwa' | 'rozmiar'>[], teraz: Date): string[] {
  const kopie = pliki.filter(({ nazwa }) => wzorNazwy.test(nazwa)).sort((lewa, prawa) => lewa.nazwa < prawa.nazwa ? 1 : -1);
  const malejaco = kopie.map(({ nazwa }) => nazwa);
  const poczatekOkna = teraz.getTime() - oknoPelne;
  let rozmiarOkna = 0;
  const zostaja = new Set([
    ...malejaco.slice(0, liczbaNajnowszych),
    ...kopie.slice(0, limitOkna).filter(({ nazwa, rozmiar }) => Date.parse(czasZNazwy(nazwa)) >= poczatekOkna && (rozmiarOkna += rozmiar) <= limitRozmiaruOkna).map(({ nazwa }) => nazwa),
    ...kopie.filter((kopia, i) => i > 0 && kopie[i - 1].rozmiar < kopia.rozmiar * progSpadku).slice(0, liczbaPrzedSpadkiem).map(({ nazwa }) => nazwa),
  ]);
  const dni = new Set<string>();
  const miesiace = new Set<string>();
  for (const nazwa of malejaco) {
    const dzien = czasZNazwy(nazwa).slice(0, 10);
    const miesiac = dzien.slice(0, 7);
    if (!dni.has(dzien) && dni.size < liczbaDni) { dni.add(dzien); zostaja.add(nazwa); }
    if (!miesiace.has(miesiac)) { miesiace.add(miesiac); zostaja.add(nazwa); }
  }
  return malejaco.filter((nazwa) => !zostaja.has(nazwa));
}

async function nazwyKopii(katalog: string): Promise<string[]> {
  try {
    return (await readdir(katalog, { withFileTypes: true })).filter((wpis) => wpis.isFile() && wzorNazwy.test(wpis.name)).map((wpis) => wpis.name).sort().reverse();
  } catch (blad) {
    if ((blad as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw blad;
  }
}

async function opis(katalog: string, nazwa: string): Promise<OpisKopiiLokalnej> {
  return { nazwa, zapisano: czasZNazwy(nazwa), rozmiar: (await stat(join(katalog, nazwa))).size };
}

async function zapiszPlik(katalog: string, nazwa: string, tresc: string): Promise<void> {
  const tymczasowy = join(katalog, `${nazwa}.${randomUUID()}.tmp`);
  try {
    const plik = await open(tymczasowy, 'wx');
    try { await plik.writeFile(tresc, 'utf8'); await plik.sync(); } finally { await plik.close(); }
    if (await readFile(tymczasowy, 'utf8') !== tresc) throw new Error('Zapis kopii jest niepełny.');
    await rename(tymczasowy, join(katalog, nazwa));
  } finally {
    await rm(tymczasowy, { force: true });
  }
}

const policzSkrot = (kopia: Record<string, unknown>) => createHash('sha256').update(JSON.stringify([kopia.schemaVersion, kopia.data])).digest('hex').slice(0, 16);

// Nazwa nie dowodzi treści: plik mógł zostać ucięty lub zmieniony poza aplikacją.
async function zawieraDane(katalog: string, nazwa: string, skrot: string): Promise<boolean> {
  try {
    const kopia: unknown = JSON.parse(await readFile(join(katalog, nazwa), 'utf8'));
    return rekord(kopia) && policzSkrot(kopia) === skrot;
  } catch { return false; }
}

// Błąd porządkowania nie unieważnia zapisanej kopii; następny zapis ponowi próbę.
async function uporzadkuj(katalog: string, teraz: Date): Promise<void> {
  try {
    const wszystkie = await Promise.all((await nazwyKopii(katalog)).map((plik) => opis(katalog, plik)));
    for (const zbedna of wybierzDoUsuniecia(wszystkie, teraz)) await rm(join(katalog, zbedna), { force: true });
  } catch { /* np. plik otwarty w innym programie */ }
}

let kolejka: Promise<unknown> = Promise.resolve();

/** Zapisuje kopię, jeśli dane różnią się od najnowszej. Pełną walidację rekordów wykonuje aplikacja przy eksporcie i imporcie. */
export function zapiszKopie(wejscie: unknown, katalog = domyslnyKatalogKopii(), zegar: () => Date = () => new Date()): Promise<WynikKopiiLokalnej> {
  const wynik = kolejka.then(async (): Promise<WynikKopiiLokalnej> => {
    const kopia = rekord(wejscie) ? wejscie.kopia : undefined;
    if (!rekord(kopia) || kopia.format !== 'centrum-projektowe' || !Number.isSafeInteger(kopia.schemaVersion) || !rekord(kopia.data)
      || !Array.isArray(kopia.data.projekty) || !Array.isArray(kopia.data.wpisy)) return { status: 'BLAD', komunikat: 'To nie jest kopia Centrum Projektowego.' };
    // Pusta baza zwykle oznacza nowy profil lub utratę danych, więc nie może wypierać wcześniejszych kopii.
    if (!Object.values(kopia.data).some((magazyn) => Array.isArray(magazyn) && magazyn.length > 0)) return { status: 'BLAD', komunikat: 'Brak danych do skopiowania.' };
    try {
      await mkdir(katalog, { recursive: true });
      const skrot = policzSkrot(kopia);
      const [najnowsza] = await nazwyKopii(katalog);
      if (najnowsza && wzorNazwy.exec(najnowsza)![6] === skrot && await zawieraDane(katalog, najnowsza, skrot)) return { status: 'BEZ_ZMIAN', kopia: await opis(katalog, najnowsza), katalog };
      const teraz = zegar();
      const nazwa = `centrum-${teraz.toISOString().replace(/[:.]/g, '-')}-${skrot}.json`;
      await zapiszPlik(katalog, nazwa, JSON.stringify(kopia, null, 2));
      const zapisana = await opis(katalog, nazwa);
      await uporzadkuj(katalog, teraz);
      return { status: 'ZAPISANO', kopia: zapisana, katalog };
    } catch {
      return { status: 'BLAD', komunikat: `Nie udało się zapisać kopii w folderze ${katalog}. Sprawdź wolne miejsce i uprawnienia.` };
    }
  });
  kolejka = wynik;
  return wynik;
}

export async function listaKopii(katalog = domyslnyKatalogKopii()): Promise<ListaKopiiLokalnych> {
  try {
    return { status: 'ODCZYTANO', kopie: await Promise.all((await nazwyKopii(katalog)).map((nazwa) => opis(katalog, nazwa))), katalog };
  } catch {
    return { status: 'BLAD', komunikat: `Nie udało się odczytać folderu ${katalog}.` };
  }
}

export async function odczytajKopie(wejscie: unknown, katalog = domyslnyKatalogKopii()): Promise<{ status: 'ODCZYTANO'; tresc: string } | { status: 'BLAD'; komunikat: string }> {
  const nazwa = rekord(wejscie) ? wejscie.nazwa : undefined;
  if (typeof nazwa !== 'string' || !wzorNazwy.test(nazwa)) return { status: 'BLAD', komunikat: 'Niepoprawna nazwa kopii.' };
  try {
    return { status: 'ODCZYTANO', tresc: await readFile(join(katalog, nazwa), 'utf8') };
  } catch {
    return { status: 'BLAD', komunikat: 'Nie udało się odczytać tej kopii.' };
  }
}
