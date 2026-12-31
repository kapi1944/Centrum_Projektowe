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
  const { stan } = kopia;
  useEffect(() => {
    if (!hub) return;
    let aktywny = true;
    void hub.listaKopii().then((wynik) => { if (aktywny) ustawListe(wynik); });
    return () => { aktywny = false; };
  }, [hub, stan]);

  return <section aria-labelledby="kopie-automatyczne">
    <h2 id="kopie-automatyczne">Kopie automatyczne</h2>
    <p><EtykietaStatusu ton={stan.rodzaj === 'ZAPISANA' ? 'sukces' : stan.rodzaj === 'BLAD' ? 'ostrzezenie' : 'neutralny'}>
      {stan.rodzaj === 'ZAPISANA' ? `Aktualna, zapisana ${formatujDate(stan.zapisano)}` : stan.rodzaj === 'BLAD' ? 'Nie zapisano kopii' : 'Jeszcze nie zapisano kopii'}</EtykietaStatusu></p>
    {stan.rodzaj === 'BLAD' && <p>{stan.komunikat} Aplikacja ponowi próbę za minutę.</p>}
    <p>Aplikacja zapisuje kopię na dysku po uruchomieniu i po każdej zmianie. {lista?.status === 'ODCZYTANO' && <>Folder: <code>{lista.katalog}</code>. Dla ochrony przed awarią dysku kopiuj go też na inny nośnik.</>}</p>
    <button disabled={zajety || !hub} onClick={() => void kopia.zapiszTeraz()}>Zapisz kopię teraz</button>
    {lista?.status === 'ODCZYTANO' && lista.kopie.length > 0 && <details>
      <summary>Przywróć z kopii automatycznej ({lista.kopie.length})</summary>
      <ul className="lista-rekordow">{lista.kopie.map((plik) => <li key={plik.nazwa}>
        <p>{formatujDate(plik.zapisano)} · {Math.max(1, Math.round(plik.rozmiar / 1024))} KB</p>
        <button className="przycisk-drugorzedny" disabled={zajety} aria-label={`Sprawdź kopię z ${formatujDate(plik.zapisano)}`} onClick={() => void wczytaj(plik.nazwa)}>Sprawdź tę kopię</button>
      </li>)}</ul>
    </details>}
  </section>;
}
