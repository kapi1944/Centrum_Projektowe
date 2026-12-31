import { afterEach, describe, expect, it, vi } from 'vitest';
import { hubLokalny } from './hubLokalny';

afterEach(() => vi.restoreAllMocks());
const odpowiedz = (dane: unknown, kod = 200) => vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify(dane), { status: kod }));

describe('Klient lokalnego Huba', () => {
  it('przyjmuje poprawną listę i przekazuje błąd Huba bez zmian', async () => {
    const lista = { status: 'ODCZYTANO', katalog: 'C:\\k', kopie: [{ nazwa: 'centrum-1.json', zapisano: '2026-12-31T10:00:00.000Z', rozmiar: 5 }] };
    odpowiedz(lista);
    expect(await hubLokalny.listaKopii()).toEqual(lista);
    odpowiedz({ status: 'BLAD', komunikat: 'Brak miejsca.' });
    expect(await hubLokalny.listaKopii()).toEqual({ status: 'BLAD', komunikat: 'Brak miejsca.' });
  });

  it('zamienia brak połączenia, 403 i zły kształt na czytelny błąd', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Offline'));
    expect(await hubLokalny.skanuj(['C:\\x'])).toMatchObject({ status: 'BLAD', komunikat: expect.stringContaining('nie odpowiada') });
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 403 }));
    expect(await hubLokalny.listaKopii()).toMatchObject({ komunikat: expect.stringContaining('127.0.0.1:5173') });
    // Starszy Hub bez tych tras odpowiada 404 bez treści.
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('', { status: 404 }));
    expect(await hubLokalny.listaKopii()).toMatchObject({ komunikat: expect.stringContaining('niepoprawną odpowiedź') });
    odpowiedz({ status: 'ODCZYTANO', repozytoria: [{ sciezka: 5 }], ostrzezenia: [] });
    expect((await hubLokalny.skanuj(['C:\\x'])).status).toBe('BLAD');
  });
});
