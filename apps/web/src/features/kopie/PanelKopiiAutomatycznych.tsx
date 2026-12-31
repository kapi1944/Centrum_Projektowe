import { useEffect, useState } from 'react';
import type { HubLokalny } from '../../domain/hubLokalny';
import { formatujDate } from '../../shared/formatujDate';
import { EtykietaStatusu } from '../../shared/Komponenty';
import type { KopiaAutomatyczna } from './useKopiaAutomatyczna';

type Lista = Awaited<ReturnType<HubLokalny['listaKopii']>>;

export function PanelKopiiAutomatycznych({ hub, kopia, zajety, wczytaj }: {
  hub?: HubLokalny; kopia: KopiaAutomatyczna; zajety: boolean; wczytaj: (nazwa: string) => Promise<void>;
}) {
  const [lista, ustawListe] = useState<Lista | null>(null);
  const [odczyt, ustawOdczyt] = useState(0);
  const { stan } = kopia;
  useEffect(() => {
    if (!hub) return;
    let aktywny = true;
    void hub.listaKopii().then((wynik) => { if (aktywny) ustawListe(wynik); });
    return () => { aktywny = false; };
  }, [hub, stan, odczyt]);
  const kopie = lista?.status === 'ODCZYTANO' ? lista.kopie : [];

  return <section aria-labelledby="kopie-automatyczne">
    <h2 id="kopie-automatyczne">Kopie automatyczne</h2>
    <p><EtykietaStatusu ton={stan.rodzaj === 'ZAPISANA' ? 'sukces' : stan.rodzaj === 'BLAD' ? 'ostrzezenie' : 'neutralny'}>
      {stan.rodzaj === 'ZAPISANA' ? `Aktualna, zapisana ${formatujDate(stan.zapisano)}` : stan.rodzaj === 'BLAD' ? 'Nie zapisano kopii' : stan.rodzaj === 'ZAPISYWANIE' ? 'Zapisywanie…' : 'Jeszcze nie zapisano kopii'}</EtykietaStatusu></p>
    {stan.rodzaj === 'BLAD' && <p>{stan.komunikat} Aplikacja ponowi próbę za minutę.</p>}
    {lista?.status === 'BLAD' && <p role="alert">Nie można odczytać listy kopii, więc nie wiadomo, czy są na dysku. {lista.komunikat} <button className="przycisk-drugorzedny" onClick={() => ustawOdczyt((obecny) => obecny + 1)}>Spróbuj ponownie</button></p>}
    {stan.rodzaj === 'PUSTA' && kopie.length > 0 && <p role="alert">Aplikacja nie ma danych, ale na dysku są kopie. Ostatnia jest z {formatujDate(kopie[0].zapisano)}. Możesz ją przywrócić poniżej.</p>}
    <p>Aplikacja zapisuje kopię na dysku po uruchomieniu i po każdej zmianie. {lista?.status === 'ODCZYTANO' && <>Folder: <code>{lista.katalog}</code>. Dla ochrony przed awarią dysku kopiuj go też na inny nośnik.</>}</p>
    {/rekord /.test(stan.rodzaj === 'BLAD' ? stan.komunikat : '') && <p>Ten zapis powstał, zanim aplikacja zaczęła sprawdzać treść. Kopie wrócą po zmianie reguły lub rekordu; przekaż ten komunikat agentowi pracującemu nad Centrum.</p>}
    <button disabled={zajety || !hub} onClick={() => void kopia.zapiszTeraz()}>Zapisz kopię teraz</button>
    {kopie.length > 0 && <details open={stan.rodzaj === 'PUSTA' || undefined}>
      <summary>Przywróć z kopii automatycznej ({kopie.length})</summary>
      <ul className="lista-rekordow">{kopie.map((plik) => <li key={plik.nazwa}>
        <p>{formatujDate(plik.zapisano)} · {Math.max(1, Math.round(plik.rozmiar / 1024))} KB</p>
        <button className="przycisk-drugorzedny" disabled={zajety} aria-label={`Sprawdź kopię z ${formatujDate(plik.zapisano)}`} onClick={() => void wczytaj(plik.nazwa)}>Sprawdź tę kopię</button>
      </li>)}</ul>
    </details>}
  </section>;
}
