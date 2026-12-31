import { PanelRealizacji, PunktRealizacji } from '../features/realizacja/PanelRealizacji';
import type { OperacjaRealizacji, StanRealizacji } from '../domain/realizacja';
import type { Decyzja } from '../domain/ustalenia';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { etykietyZrodel, statusyProjektu, type Projekt as ModelProjektu, type ZdarzenieAktywnosci, type ZmianaProjektu } from '../domain/modele';
import { FormularzProjektu } from '../features/projekty/FormularzProjektu';
import { FormularzPunktuPowrotu } from '../features/projekty/FormularzPunktuPowrotu';
import { formatujDate } from '../shared/formatujDate';
import type { ObrazProjektu } from '../domain/stanProjektu';
import type { DaneKopii } from '../domain/kopieZapasowe';
import type { OperacjaRepozytorium } from '../domain/kontekstRepozytorium';
import { SprawdzStanProjektu } from '../features/projekty/SprawdzStanProjektu';
import { StanTeraz } from './WymagaUwagi';
import { tonStatusuProjektu } from '../shared/tonStatusu';
import { EtykietaStatusu, PrzyciskAkcji } from '../shared/Komponenty';

export function Projekt({ projekty, zdarzenia, zmienProjekt, realizacja, decyzje, wykonajRealizacje, obrazyProjektow, dane, wykonajRepozytorium }: {
  obrazyProjektow: ObrazProjektu[]; dane: DaneKopii; wykonajRepozytorium: (operacja: OperacjaRepozytorium) => Promise<void>;
  realizacja: StanRealizacji; decyzje: Decyzja[]; wykonajRealizacje: (operacja: OperacjaRealizacji) => Promise<void>;
  projekty: ModelProjektu[];
  zdarzenia: ZdarzenieAktywnosci[];
  zmienProjekt: (id: string, zmiana: ZmianaProjektu) => Promise<void>;
}) {
  const { projektId } = useParams();
  const projekt = projekty.find((projekt) => projekt.id === projektId);
  const [blad, ustawBlad] = useState('');
  const [archiwizowanie, ustawArchiwizowanie] = useState(false);
  const [edycja, ustawEdycje] = useState(false);
  const [edycjaPunktu, ustawEdycjePunktu] = useState(false);
  if (!projekt) return <><h1>Nie znaleziono projektu</h1><Link to="/projekty">Wróć do projektów</Link></>;

  async function zmienArchiwum(rodzaj: 'archiwizacja' | 'przywrocenie') {
    if (!projekt) return;
    ustawBlad('');
    ustawArchiwizowanie(true);
    try { await zmienProjekt(projekt.id, rodzaj === 'archiwizacja' ? { rodzaj } : { rodzaj, zarchiwizowano: projekt.zarchiwizowano ?? '' }); }
    catch { ustawBlad(`Nie udało się ${rodzaj === 'archiwizacja' ? 'zarchiwizować projektu' : 'przywrócić projektu z archiwum'}. Odśwież stronę i spróbuj ponownie.`); }
    finally { ustawArchiwizowanie(false); }
  }

  const historia = zdarzenia.filter((zdarzenie) => zdarzenie.projektId === projekt.id || zdarzenie.projektIds?.includes(projekt.id))
    .sort((lewe, prawe) => prawe.utworzono.localeCompare(lewe.utworzono)).slice(0, 20);
  const obraz = obrazyProjektow.find((obraz) => obraz.migawka.projektId === projekt.id);

  return <>
    <Link to="/projekty">Wszystkie projekty</Link>
    <h1>{projekt.nazwa}</h1>
    <nav className="zakladki-projektu" aria-label="Moduły projektu">
      <Link to={`/projekty/${projekt.id}/ustalenia`}>Ustalenia projektu</Link>
      <Link to={`/projekty/${projekt.id}/korekty`}>Korekty i rewizje planu</Link>
      <Link to={`/projekty/${projekt.id}/repozytoria`}>Repozytoria i generator kontekstu</Link>
    </nav>
    <p><EtykietaStatusu ton={tonStatusuProjektu(projekt)}>{statusyProjektu[projekt.status]}</EtykietaStatusu></p>
    {projekt.zarchiwizowano && <p role="status">Projekt archiwalny od {formatujDate(projekt.zarchiwizowano)}. Dane i historia zostały zachowane.</p>}
    {projekt.zarchiwizowano && <p><PrzyciskAkcji onClick={() => void zmienArchiwum('przywrocenie')} disabled={archiwizowanie}>{archiwizowanie ? 'Przywracanie…' : 'Przywróć z archiwum'}</PrzyciskAkcji></p>}
    <p className="surowy-wpis">{projekt.opis || 'Brak opisu.'}</p>
    <p>Ostatnia aktywność: {formatujDate(projekt.ostatniaAktywnosc)}</p>
    <small>Utworzono: {formatujDate(projekt.utworzono)} · Zaktualizowano: {formatujDate(projekt.zaktualizowano)}</small>
    {obraz && <StanTeraz migawka={obraz.migawka} uwaga={obraz.uwaga} />}
    <SprawdzStanProjektu projekt={projekt} dane={dane} obraz={obraz} wykonaj={wykonajRepozytorium} />
    <section className="punkt-powrotu" aria-labelledby="pamiec-projektu">
      <h2 id="pamiec-projektu">Gdzie skończyłem?</h2>
      <h3>Ostatnio robiłem</h3><p className="surowy-wpis">{projekt.ostatnioPracowanoNad || 'Nie uzupełniono.'}</p>
      <h3>Aktualny stan</h3><p className="surowy-wpis">{projekt.podsumowanieAktualnegoStanu || 'Nie uzupełniono.'}</p>
      <h3>Następny krok</h3><p className="surowy-wpis">{projekt.nastepnyKrok || 'Nie uzupełniono.'}</p>
      <PunktRealizacji projektId={projekt.id} realizacja={realizacja} />
      <h3>Ostatnia aktywność</h3><p>{formatujDate(projekt.ostatniaAktywnosc)}</p>
      {!projekt.zarchiwizowano && !edycja && !edycjaPunktu && <button disabled={archiwizowanie} onClick={() => ustawEdycjePunktu(true)}>Aktualizuj punkt powrotu</button>}
      {edycjaPunktu && <FormularzPunktuPowrotu poczatkoweDane={projekt} anuluj={() => ustawEdycjePunktu(false)} zapiszDane={async (dane) => {
        await zmienProjekt(projekt.id, { rodzaj: 'punktPowrotu', dane });
        ustawEdycjePunktu(false);
      }} />}
    </section>
    {!projekt.zarchiwizowano && !edycjaPunktu && <>
      <button onClick={() => ustawEdycje(!edycja)} disabled={archiwizowanie}>{edycja ? 'Zamknij edycję' : 'Edytuj projekt'}</button>
      {edycja && <FormularzProjektu key={projekt.id} poczatkoweDane={projekt} etykietaPrzycisku="Zapisz zmiany" zapiszDane={async (dane) => {
        await zmienProjekt(projekt.id, { rodzaj: 'edycja', dane });
        ustawEdycje(false);
      }} />}
      {!edycja && <p><PrzyciskAkcji wariant="niebezpieczny" onClick={() => void zmienArchiwum('archiwizacja')} disabled={archiwizowanie}>{archiwizowanie ? 'Archiwizowanie…' : 'Archiwizuj projekt'}</PrzyciskAkcji></p>}
    </>}
    {blad && <p role="alert">{blad}</p>}
    <PanelRealizacji projekt={projekt} realizacja={realizacja} decyzje={decyzje} wykonaj={wykonajRealizacje} />
    <section aria-labelledby="historia-projektu">
      <h2 id="historia-projektu">Historia projektu</h2>
      <p>Ostatnie 20 zdarzeń. Historia jest rejestrowana od Etapu 1.</p>
      {historia.length === 0 ? <p>Brak zarejestrowanych zdarzeń.</p> : <ol className="lista-rekordow">{historia.map((zdarzenie) => <li key={zdarzenie.id}>
        <strong>{zdarzenie.typZdarzenia === 'CAPTURE_ANALYZED' ? 'Wygenerowano analizę wpisu — wymaga weryfikacji' : zdarzenie.typZdarzenia === 'CAPTURE_REVIEWED' ? 'Zakończono weryfikację analizy wpisu' : zdarzenie.tytul}</strong>
        <p>{formatujDate(zdarzenie.utworzono)} · {{ PROJECT: 'Projekt', CAPTURE: 'Wpis', DECISION: 'Decyzja', IMPACT: 'Wpływ', WORK_ITEM: 'Element pracy', QUESTION: 'Pytanie', BLOCKER: 'Blokada', CORRECTION: 'Korekta' }[zdarzenie.typEncji]} · {zdarzenie.zrodlo.nazwa} ({etykietyZrodel[zdarzenie.zrodlo.typ]})</p>
        {zdarzenie.opis && <p className="surowy-wpis">{zdarzenie.opis}</p>}
      </li>)}</ol>}
    </section>
  </>;
}
