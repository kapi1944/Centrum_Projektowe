import { sprawdzWynikLokalny, type WynikSprawdzeniaLokalnego } from '../domain/lokalneRepozytorium';

// Lokalny Hub z launchera lub `npm run dev:hub`; adres i port zgodne z apps/hub. Zmienną ustawia tylko `npm run dev:agent`.
export const adresLokalnegoHuba: string = import.meta.env?.VITE_ADRES_HUBA || 'http://127.0.0.1:3001';
const limitCzasuHuba = 8000;

// Odczyt wskazanego folderu, bez zapisu i bez sieci. Kopie i skan: hubLokalny.ts.
export async function sprawdzLokalneRepozytorium(sciezka: string, sygnal?: AbortSignal): Promise<WynikSprawdzeniaLokalnego> {
  const kontroler = new AbortController();
  const przerwij = () => kontroler.abort();
  sygnal?.addEventListener('abort', przerwij, { once: true });
  const limit = setTimeout(() => kontroler.abort(), limitCzasuHuba);
  let odpowiedz: Response;
  try {
    odpowiedz = await fetch(`${adresLokalnegoHuba}/repozytorium/status`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sciezka }),
      signal: kontroler.signal, credentials: 'omit', referrerPolicy: 'no-referrer',
    });
  } catch {
    if (sygnal?.aborted) throw new Error('Anulowano sprawdzanie lokalnej wersji.');
    return { status: 'HUB_NIEDOSTEPNY', komunikat: 'Lokalny Hub nie odpowiada. Uruchom Centrum przez launcher albo `npm run dev:hub`.' };
  } finally {
    clearTimeout(limit);
    sygnal?.removeEventListener('abort', przerwij);
  }
  if (odpowiedz.status === 403) {
    return { status: 'BLAD', kod: 'BLAD_ODCZYTU', komunikat: 'Lokalny Hub odrzucił adres aplikacji. Otwórz Centrum pod adresem http://127.0.0.1:5173.' };
  }
  let dane: unknown;
  try {
    dane = await odpowiedz.json();
  } catch {
    throw new Error('Lokalny Hub zwrócił niepoprawną odpowiedź.');
  }
  return sprawdzWynikLokalny(dane);
}
