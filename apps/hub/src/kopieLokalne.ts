import { createHash, randomUUID } from 'node:crypto';
import { mkdir, open, readdir, readFile, rename, rm, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type { ListaKopiiLokalnych, OpisKopiiLokalnej, WynikKopiiLokalnej } from '@centrum-projektowe/contracts';

// Nazwa zawiera czas UTC i skrót danych; tylko pliki o tej nazwie Hub czyta i porządkuje.
const wzorNazwy = /^centrum-(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})-(\d{3})Z-([a-f0-9]{16})\.json$/;
const liczbaNajnowszych = 20;
const liczbaDni = 30;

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

// Zostają: najnowsze, ostatnia z każdego z ostatnich dni z kopiami, ostatnia z każdego miesiąca i wskazana największa.
export function wybierzDoUsuniecia(nazwy: string[], najwieksza?: string): string[] {
  const malejaco = nazwy.filter((nazwa) => wzorNazwy.test(nazwa)).sort().reverse();
  const zostaja = new Set(malejaco.slice(0, liczbaNajnowszych));
  const dni = new Set<string>();
  const miesiace = new Set<string>();
  for (const nazwa of malejaco) {
    const dzien = czasZNazwy(nazwa).slice(0, 10);
    const miesiac = dzien.slice(0, 7);
    if (!dni.has(dzien) && dni.size < liczbaDni) { dni.add(dzien); zostaja.add(nazwa); }
    if (!miesiace.has(miesiac)) { miesiace.add(miesiac); zostaja.add(nazwa); }
  }
  return malejaco.filter((nazwa) => !zostaja.has(nazwa) && nazwa !== najwieksza);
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
      const skrot = createHash('sha256').update(JSON.stringify([kopia.schemaVersion, kopia.data])).digest('hex').slice(0, 16);
      const [najnowsza] = await nazwyKopii(katalog);
      if (najnowsza && wzorNazwy.exec(najnowsza)![6] === skrot) return { status: 'BEZ_ZMIAN', kopia: await opis(katalog, najnowsza), katalog };
      const nazwa = `centrum-${zegar().toISOString().replace(/[:.]/g, '-')}-${skrot}.json`;
      await zapiszPlik(katalog, nazwa, JSON.stringify(kopia, null, 2));
      // Największa kopia zostaje, żeby seria zapisów prawie pustej bazy nie usunęła pełnych danych z tego samego dnia.
      const wszystkie = await Promise.all((await nazwyKopii(katalog)).map((plik) => opis(katalog, plik)));
      const najwieksza = wszystkie.reduce((lewa, prawa) => prawa.rozmiar > lewa.rozmiar ? prawa : lewa).nazwa;
      for (const zbedna of wybierzDoUsuniecia(wszystkie.map((plik) => plik.nazwa), najwieksza)) await rm(join(katalog, zbedna), { force: true });
      return { status: 'ZAPISANO', kopia: await opis(katalog, nazwa), katalog };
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
