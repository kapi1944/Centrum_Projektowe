import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bot as IkonaAgenta, CircleAlert as IkonaBlokady, GitPullRequest as IkonaPr, MessageCircleQuestion as IkonaDecyzji } from 'lucide-react';
import type { Projekt } from '../domain/modele';
import type { PolaczenieRepozytorium } from '../domain/kontekstRepozytorium';
import { rozpoznajAdresGitHub } from '../domain/synchronizacjaGitHub';
import { czyAktywne, miejscaZadan, polaczOdczyty, statusyZadania, wynikiKontroli, type CzytnikZadanAgentow, type KontrolaZadania, type OdczytZadan, type ZadanieAgenta } from '../domain/zadaniaAgentow';
import { formatujDate } from '../shared/formatujDate';
import { EtykietaStatusu, KafelekMetryki, Karta, NaglowekSekcji, PrzyciskAkcji, PustyStan } from '../shared/Komponenty';

const tonyStatusu = { PLANOWANE: 'neutralny', W_TOKU: 'akcent', RECENZJA: 'ostrzezenie', ZABLOKOWANE: 'blad', ZAKONCZONE: 'sukces', ANULOWANE: 'neutralny' } as const;

function adresPr(adres: string | undefined, numer: number | null): string | null {
  if (!adres || !numer || numer < 1) return null;
  try { const { wlasciciel, nazwa } = rozpoznajAdresGitHub(adres.replace(/\.git$/, '')); return `https://github.com/${wlasciciel}/${nazwa}/pull/${numer}`; } catch { return null; }
}

function ListaKontroli({ tytul, kontrole }: { tytul: string; kontrole: KontrolaZadania[] }) {
  return <><h4>{tytul}</h4>{kontrole.length ? <ul>{kontrole.map((kontrola, numer) => <li key={numer}>{wynikiKontroli[kontrola.wynik]}: {kontrola.opis}</li>)}</ul> : <p>Brak wpisów.</p>}</>;
}

function KartaZadania({ zadanie, adres }: { zadanie: ZadanieAgenta; adres?: string }) {
  const zaliczone = zadanie.kryteria.filter((kontrola) => kontrola.wynik === 'PASS').length;
  const nieudane = [...zadanie.kryteria, ...zadanie.testy].filter((kontrola) => kontrola.wynik === 'FAIL' || kontrola.wynik === 'BLOCKED');
  const pr = adresPr(adres, zadanie.pr);
  return <Karta className="karta-zadania" aria-label={`Zadanie ${zadanie.id}`}>
    <div className="wiersz-zadania"><strong>{zadanie.id}</strong><EtykietaStatusu ton={zadanie.czekaNaScalenie ? 'ostrzezenie' : tonyStatusu[zadanie.status]}>{zadanie.czekaNaScalenie ? 'Czeka na scalenie' : statusyZadania[zadanie.status]}</EtykietaStatusu></div>
    <h3>{zadanie.tytul}</h3>
    <p className="wiersz-zadania"><span><IkonaAgenta size={16} aria-hidden="true" /> {zadanie.agent}, {zadanie.rola}</span><span>Ryzyko {zadanie.ryzyko}</span></p>
    {zadanie.kryteria.length > 0 && <label className="postep-zadania">Kryteria odbioru: {zaliczone} z {zadanie.kryteria.length}<progress max={zadanie.kryteria.length} value={zaliczone} /></label>}
    {nieudane.map((kontrola, numer) => <p key={numer} className="sprawa-zadania"><IkonaBlokady size={16} aria-hidden="true" /> {wynikiKontroli[kontrola.wynik]}: {kontrola.opis}</p>)}
    {zadanie.blokady.map((blokada, numer) => <p key={numer} className="sprawa-zadania"><IkonaBlokady size={16} aria-hidden="true" /> Blokada: {blokada}</p>)}
    {zadanie.decyzje.map((decyzja, numer) => <p key={numer} className="sprawa-zadania"><IkonaDecyzji size={16} aria-hidden="true" /> Do decyzji: {decyzja}</p>)}
    {zadanie.nastepneKroki.length > 0 && <p>Dalej: {zadanie.nastepneKroki.join('; ')}</p>}
    <p className="wiersz-zadania"><span>{zadanie.recenzja ? `Recenzja: ${zadanie.recenzja.wynik.toLowerCase()} (${zadanie.recenzja.recenzent})` : 'Bez recenzji'}</span>
      {zadanie.pr !== null && <span><IkonaPr size={16} aria-hidden="true" /> {pr ? <a href={pr} target="_blank" rel="noreferrer">PR {zadanie.pr}</a> : `PR ${zadanie.pr}`}</span>}</p>
    <small>{formatujDate(zadanie.ostatnieZdarzenie.czas)}: {zadanie.ostatnieZdarzenie.zdarzenie}</small>
    <details><summary>Szczegóły zadania {zadanie.id}</summary>
      <ListaKontroli tytul="Kryteria odbioru" kontrole={zadanie.kryteria} /><ListaKontroli tytul="Testy" kontrole={zadanie.testy} />
      <h4>{czyAktywne(zadanie) ? 'Zajęte pliki' : 'Zakres zadania'}</h4><ul>{zadanie.zakres.map((sciezka) => <li key={sciezka}><code>{sciezka}</code></li>)}</ul>
      <p>Gałąź: {zadanie.galaz ?? 'brak'} · Zależy od: {zadanie.zaleznosci.join(', ') || 'niczego'}</p>
    </details>
  </Karta>;
}

export function ZadaniaAgentow({ projekty, repozytoria, czytnik }: { projekty: Projekt[]; repozytoria: PolaczenieRepozytorium[]; czytnik?: CzytnikZadanAgentow }) {
  const miejsca = useMemo(() => miejscaZadan(projekty, repozytoria), [projekty, repozytoria]);
  const [odczyty, ustawOdczyty] = useState<Record<string, { numer: number; odczyt: OdczytZadan }>>({});
  const [numer, ustawNumer] = useState(0);
  const [wszystkie, ustawWszystkie] = useState(false);
  useEffect(() => {
    if (!czytnik || !miejsca.length) return;
    let aktualny = true;
    // Każde repozytorium pojawia się od razu po odczycie, więc jedno wolne nie wstrzymuje pozostałych.
    for (const { sciezka } of miejsca) void czytnik.zadaniaAgentow(sciezka).then((odczyt) => { if (aktualny) ustawOdczyty((obecne) => ({ ...obecne, [sciezka]: { numer, odczyt } })); });
    return () => { aktualny = false; };
  }, [czytnik, miejsca, numer]);

  const trwa = !!czytnik && miejsca.some(({ sciezka }) => odczyty[sciezka]?.numer !== numer);
  // Przy odświeżaniu poprzedni wynik zostaje na ekranie, dopóki nie przyjdzie nowy.
  const pary = miejsca.flatMap((miejsce) => { const zapis = odczyty[miejsce.sciezka]; return zapis ? [{ miejsce, odczyt: zapis.odczyt }] : []; });
  const odczytane = polaczOdczyty(pary);
  const bledy = pary.flatMap(({ miejsce, odczyt }) => odczyt.status === 'BLAD' ? [{ miejsce, komunikat: odczyt.komunikat }] : []);
  const bezRejestru = pary.filter(({ odczyt }) => odczyt.status === 'BRAK_REJESTRU').map(({ miejsce }) => miejsce.nazwa);
  const aktywne = odczytane.flatMap(({ odczyt }) => odczyt.zadania.filter(czyAktywne));

  return <>
    <NaglowekSekcji poziom={1} tytul="Zadania agentów" opis="Kto nad czym pracuje, według plików zadania/ w repozytoriach. Widoczne są zmiany zapisane w commitach, z gałęzi lokalnych i ostatnio pobranych z GitHuba.">
      <PrzyciskAkcji wariant="drugorzedny" disabled={trwa || !czytnik || !miejsca.length} onClick={() => ustawNumer((obecny) => obecny + 1)}>{trwa ? 'Odczytywanie…' : 'Odśwież'}</PrzyciskAkcji>
    </NaglowekSekcji>
    {!czytnik ? <p role="alert">Ten widok wymaga lokalnego Huba. Uruchom Centrum skrótem z pulpitu.</p>
      : !miejsca.length ? <PustyStan>Żaden aktywny projekt nie ma repozytorium z lokalną ścieżką. <Link to="/projekty/import">Importuj projekty z dysku</Link>.</PustyStan> : <>
      {trwa && pary.length < miejsca.length && <p role="status">Odczytywanie zadań z repozytoriów…</p>}
      {odczytane.length > 0 && <>
        <div className="siatka-metryk">
          <KafelekMetryki etykieta="Aktywne zadania" wartosc={aktywne.length} opis="Trwające lub czekające na scalenie" />
          <KafelekMetryki etykieta="Blokady" wartosc={aktywne.reduce((suma, zadanie) => suma + zadanie.blokady.length, 0)} opis="W aktywnych zadaniach" />
          <KafelekMetryki etykieta="Do decyzji" wartosc={aktywne.reduce((suma, zadanie) => suma + zadanie.decyzje.length, 0)} opis="Pytania agentów do Ciebie" />
        </div>
        <label className="przelacznik-zadan"><input type="checkbox" checked={wszystkie} onChange={(zdarzenie) => ustawWszystkie(zdarzenie.target.checked)} /> Pokaż też planowane, zakończone i anulowane</label>
      </>}
      {bledy.map(({ miejsce, komunikat }) => <p role="alert" key={miejsce.sciezka}>{miejsce.nazwa}: {komunikat}</p>)}
      {odczytane.map(({ miejsce, odczyt }) => {
        const widoczne = odczyt.zadania.filter((zadanie) => wszystkie || czyAktywne(zadanie));
        return <section key={miejsce.sciezka} aria-label={`Zadania: ${miejsce.nazwa}`}>
          <NaglowekSekcji tytul={miejsce.nazwa} opis={`Odczytano ${formatujDate(odczyt.czas)}`}><span>{miejsce.projekty.map((projekt) => <Link key={projekt.id} to={`/projekty/${projekt.id}`}>{projekt.nazwa}</Link>)}</span></NaglowekSekcji>
          {odczyt.uwagi.length > 0 && <div role="alert"><strong>Uwagi do rejestru</strong><ul>{odczyt.uwagi.map((uwaga) => <li key={uwaga}>{uwaga}</li>)}</ul></div>}
          {widoczne.length ? <div className="siatka-zadan">{widoczne.map((zadanie) => <KartaZadania key={zadanie.id} zadanie={zadanie} adres={miejsce.adres} />)}</div> : <PustyStan>Brak aktywnych zadań.</PustyStan>}
        </section>;
      })}
      {bezRejestru.length > 0 && <p>Bez rejestru zadań (katalog zadania/): {bezRejestru.join(', ')}.</p>}
    </>}
  </>;
}
