import { useEffect, useMemo, useRef, useState } from 'react';
import type { DaneKopii } from '../../domain/kopieZapasowe';
import type { Projekt } from '../../domain/modele';
import type { ObrazProjektu } from '../../domain/stanProjektu';
import type { OperacjaRepozytorium } from '../../domain/kontekstRepozytorium';
import { stanyWeryfikacji, zrodlaObserwacji } from '../../domain/kontekstRepozytorium';
import { statusyWorkflow } from '../../domain/synchronizacjaGitHub';
import { polecenieAudytuRepozytorium, raportJakoMarkdown, zbudujRaportStanuProjektu } from '../../domain/raportStanuProjektu';
import { formatujDate } from '../../shared/formatujDate';

// Raport składany z danych lokalnych. Sieć tylko po jawnym kliknięciu „Odśwież z GitHub”.
export function SprawdzStanProjektu({ projekt, dane, obraz, wykonaj }: {
  projekt: Projekt; dane: DaneKopii; obraz: ObrazProjektu | undefined; wykonaj: (operacja: OperacjaRepozytorium) => Promise<void>;
}) {
  const [sprawdzono, ustawSprawdzono] = useState<number | null>(null);
  const [zajety, ustawZajety] = useState(false);
  const [komunikat, ustawKomunikat] = useState('');
  const blokada = useRef(false);
  const kontroler = useRef<AbortController | null>(null);
  useEffect(() => () => kontroler.current?.abort(), []);
  const raport = useMemo(() => sprawdzono === null ? null : zbudujRaportStanuProjektu(dane, projekt, obraz, new Date(sprawdzono).toISOString()), [sprawdzono, dane, projekt, obraz]);

  async function odswiez(repoId: string) {
    const repo = dane.polaczeniaRepozytoriow.find((rekord) => rekord.id === repoId);
    if (!repo || blokada.current) return;
    blokada.current = true; ustawZajety(true); ustawKomunikat('');
    try {
      kontroler.current = new AbortController();
      // Klient GitHub ładowany dopiero przy odświeżeniu, żeby nie obciążać otwarcia karty projektu.
      const { synchronizujRepozytorium } = await import('../../infrastructure/synchronizacjaGitHubWspolna');
      await synchronizujRepozytorium(repo, dane, wykonaj, kontroler.current.signal);
      ustawSprawdzono(new Date().getTime());
      ustawKomunikat('Zakończono próbę odświeżenia. Wynik i ewentualny błąd są zapisane w statusie repozytorium.');
    } catch (blad) { ustawKomunikat(blad instanceof Error ? blad.message : 'Nie udało się odświeżyć repozytorium.'); }
    finally { blokada.current = false; ustawZajety(false); }
  }
  async function kopiuj(tekst: string, opis: string) {
    try { await navigator.clipboard.writeText(tekst); ustawKomunikat(`Skopiowano: ${opis}.`); }
    catch { ustawKomunikat('Nie udało się skopiować automatycznie. Zaznacz tekst poniżej i skopiuj go ręcznie.'); }
  }

  return <section aria-labelledby="sprawdz-stan">
    <h2 id="sprawdz-stan">Sprawdź stan projektu</h2>
    <p>Raport powstaje z danych zapisanych w aplikacji i niczego nie zmienia. GitHub jest odczytywany tylko po kliknięciu „Odśwież z GitHub”.</p>
    <button onClick={() => { ustawKomunikat(''); ustawSprawdzono(Date.now()); }}>{raport ? 'Sprawdź ponownie' : 'Sprawdź stan projektu'}</button>
    {raport && <>
      <p>Raport z: {formatujDate(raport.wygenerowano)} · dane domenowe z: {formatujDate(raport.stanDanychNa)}</p>
      <p>Blokery: {raport.liczby.blokery} · otwarte pytania: {raport.liczby.otwartePytania} · aktualna praca: {raport.liczby.aktualnaPraca} · wymaga uwagi: {raport.liczby.uwaga} (wysokie lub krytyczne: {raport.liczby.uwagaWysoka})</p>
      <p>Następny krok: <span className="surowy-wpis">{raport.nastepnyKrok || 'Brak.'}</span></p>
      <h3>Repozytoria</h3>
      {!raport.repozytoria.length && <p>Brak powiązanych repozytoriów.</p>}
      <ul className="lista-rekordow">{raport.repozytoria.map((repo) => <li key={repo.repoId}>
        <strong>{repo.nazwa}</strong>
        <p>{repo.zaobserwowano
          ? <>Gałąź {repo.galaz} · SHA {repo.commitSha ? <span title={repo.commitSha}>{repo.commitSha.slice(0, 8)}</span> : 'nieznany'} · obserwacja {formatujDate(repo.zaobserwowano)} ({repo.wiekGodzin} h temu) · {zrodlaObserwacji[repo.zrodlo!]} · {stanyWeryfikacji[repo.weryfikacja!]}</>
          : 'Brak obserwacji.'}</p>
        {repo.nieaktualne && <p role="status">Dane nieaktualne: obserwacja starsza niż 24 godziny lub jej brak.</p>}
        {repo.statusCi && <p>Ostatni workflow: {statusyWorkflow[repo.statusCi]} (pobrano {formatujDate(repo.ciPobrano!)}). Status CI nie dowodzi poprawności ani wdrożenia.</p>}
        {repo.ostrzezenia.map((tekst, numer) => <p key={numer}>Ostrzeżenie: {tekst}</p>)}
        <div className="akcje-wpisu">
          {repo.dostawca === 'GITHUB' && !!repo.adres && <button className="przycisk-drugorzedny" disabled={zajety} onClick={() => { void odswiez(repo.repoId); }}>Odśwież z GitHub: {repo.nazwa}</button>}
          <button className="przycisk-drugorzedny" onClick={() => { void kopiuj(polecenieAudytuRepozytorium(raport, repo.repoId), 'polecenie audytu'); }}>Kopiuj polecenie audytu: {repo.nazwa}</button>
        </div>
      </li>)}</ul>
      {!!raport.braki.length && <><h3>Braki w danych</h3><ul>{raport.braki.map((brak) => <li key={brak}>{brak}</li>)}</ul></>}
      <div className="akcje-wpisu"><button className="przycisk-drugorzedny" onClick={() => { void kopiuj(raportJakoMarkdown(raport), 'raport'); }}>Kopiuj raport</button></div>
      <details><summary>Polecenie dla Claude Code (/audyt-repo)</summary>
        <textarea readOnly aria-label="Polecenie audytu" rows={6} value={polecenieAudytuRepozytorium(raport)} />
      </details>
    </>}
    <p role="status">{komunikat}</p>
  </section>;
}
