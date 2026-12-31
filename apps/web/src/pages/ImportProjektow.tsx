import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { HubLokalny } from '../domain/hubLokalny';
import { polaczenieZKandydata, przygotujKandydatow, type KandydatImportu, type ZnalezioneRepozytorium } from '../domain/importProjektow';
import { sprawdzBrakSekretow, type OperacjaRepozytorium } from '../domain/kontekstRepozytorium';
import type { DaneKopii } from '../domain/kopieZapasowe';
import { statusyProjektu, type DaneProjektu } from '../domain/modele';
import type { RepozytoriumProjektowe } from '../domain/repozytorium';
import { formatujDate } from '../shared/formatujDate';
import { EtykietaStatusu, NaglowekSekcji, PustyStan } from '../shared/Komponenty';

const kluczKatalogow = 'centrum.foldery-skanu';
const domyslneKatalogi = 'C:\\GitHub\\Projects';
type Status = DaneProjektu['status'];
interface Wybor { zaznaczony: boolean; nazwa: string; status: Status | ''; projektId: string }

function zapamietaneKatalogi(): string {
  try { return localStorage.getItem(kluczKatalogow) || domyslneKatalogi; } catch { return domyslneKatalogi; }
}
const opisStanu = (repo: ZnalezioneRepozytorium) => repo.zmiany + repo.nieSledzone === 0 ? 'bez zmian lokalnych' : `zmienione pliki: ${repo.zmiany}, nieśledzone: ${repo.nieSledzone}`;

export function ImportProjektow({ dane, repozytorium, hub, odswiez, dodajProjekt, wykonajRepozytorium }: {
  dane: DaneKopii; repozytorium: RepozytoriumProjektowe; hub?: HubLokalny; odswiez: () => void;
  dodajProjekt: (dane: DaneProjektu) => Promise<string>;
  wykonajRepozytorium: (operacja: OperacjaRepozytorium) => Promise<void>;
}) {
  const [katalogi, ustawKatalogi] = useState(zapamietaneKatalogi);
  const [znalezione, ustawZnalezione] = useState<ZnalezioneRepozytorium[] | null>(null);
  const [ostrzezenia, ustawOstrzezenia] = useState<string[]>([]);
  const [wybory, ustawWybory] = useState<Record<string, Wybor>>({});
  const [zajety, ustawZajety] = useState(false);
  const [blad, ustawBlad] = useState('');
  const [komunikat, ustawKomunikat] = useState('');

  const kandydaci = przygotujKandydatow(znalezione ?? [], dane);
  const nowe = kandydaci.filter((kandydat) => !kandydat.istniejace);
  const wybor = (kandydat: KandydatImportu): Wybor => wybory[kandydat.klucz] ?? { zaznaczony: false, nazwa: kandydat.nazwa, status: '', projektId: kandydat.podobnyProjektId ?? '' };
  const zmien = (kandydat: KandydatImportu, zmiana: Partial<Wybor>) => ustawWybory((poprzednie) => ({ ...poprzednie, [kandydat.klucz]: { ...wybor(kandydat), ...zmiana } }));
  const zaznaczone = nowe.filter((kandydat) => wybor(kandydat).zaznaczony);
  const niepelne = zaznaczone.filter((kandydat) => { const w = wybor(kandydat); return !w.projektId && (!w.status || !w.nazwa.trim()); });

  async function skanuj() {
    const lista = katalogi.split('\n').map((linia) => linia.trim()).filter(Boolean);
    if (!hub || zajety) return;
    ustawZajety(true); ustawBlad(''); ustawKomunikat('');
    const wynik = await hub.skanuj(lista);
    if (wynik.status === 'BLAD') ustawBlad(wynik.komunikat);
    else {
      ustawZnalezione(wynik.repozytoria); ustawOstrzezenia(wynik.ostrzezenia); ustawWybory({});
      try { localStorage.setItem(kluczKatalogow, lista.join('\n')); } catch { /* lista folderów to tylko ułatwienie */ }
    }
    ustawZajety(false);
  }
  async function importuj() {
    if (zajety || !zaznaczone.length || niepelne.length) return;
    ustawZajety(true); ustawBlad(''); ustawKomunikat('');
    let dodane = 0;
    let pominiete = 0;
    try {
      // Zapis repozytorium sprawdza całą bazę, więc jej błąd trzeba poznać przed dodaniem pierwszego projektu.
      await repozytorium.eksportujKopie();
      for (const kandydat of zaznaczone) {
        const { nazwa, status, projektId } = wybor(kandydat);
        // Inna karta mogła dodać to repozytorium po skanie, więc decyduje stan bazy, a nie ekranu.
        const [projekty, { polaczeniaRepozytoriow }] = await Promise.all([repozytorium.pobierzProjekty(), repozytorium.pobierzRepozytoria()]);
        if (przygotujKandydatow([kandydat.glowne, ...kandydat.inneKopie], { projekty, polaczeniaRepozytoriow })[0].istniejace) { pominiete += 1; continue; }
        // Najpierw kontrola rekordu, żeby odrzucone repozytorium nie zostawiło pustego projektu.
        try { sprawdzBrakSekretow([nazwa, polaczenieZKandydata(kandydat, projektId || 'nowy', 'nowe', new Date().toISOString())]); }
        catch { throw new Error(`${kandydat.nazwa}: nazwa, adres lub ścieżka wygląda jak sekret, więc nic z tej pozycji nie zapisano.`); }
        const cel = projektId || await dodajProjekt({ nazwa, opis: '', status: status as Status, podsumowanieAktualnegoStanu: '', ostatnioPracowanoNad: '', nastepnyKrok: '' });
        // Gdy zapis repozytorium się nie uda, ponowna próba powiąże je z już dodanym projektem.
        zmien(kandydat, { projektId: cel });
        await wykonajRepozytorium({ rodzaj: 'zapisz', oczekiwanaWersja: null, rekord: polaczenieZKandydata(kandydat, cel, crypto.randomUUID(), new Date().toISOString()) });
        dodane += 1;
      }
      ustawKomunikat(`Zaimportowano: ${dodane}. Repozytoria są powiązane z projektami.${pominiete ? ` Pominięto już dodane: ${pominiete}.` : ''}`);
      if (pominiete) odswiez();
    } catch (blad) {
      ustawBlad(`Zaimportowano ${dodane} z ${zaznaczone.length}. ${blad instanceof Error ? blad.message : 'Nie udało się zapisać kolejnej pozycji.'}`);
    } finally { ustawZajety(false); }
  }

  return <>
    <NaglowekSekcji poziom={1} tytul="Import projektów z dysku" opis="Skan tylko odczytuje repozytoria Git. Nic nie trafi do rejestru, dopóki nie wybierzesz pozycji." />
    <section aria-labelledby="foldery-skanu">
      <h2 id="foldery-skanu">Foldery do przeszukania</h2>
      <label htmlFor="lista-folderow">Jeden folder w wierszu. Skan sprawdza każdy folder i dwa poziomy niżej.</label>
      <textarea id="lista-folderow" rows={3} value={katalogi} disabled={zajety} onChange={(zdarzenie) => ustawKatalogi(zdarzenie.target.value)} />
      <div className="akcje-wpisu"><button disabled={zajety || !hub || !katalogi.trim()} onClick={() => void skanuj()}>{zajety && !znalezione ? 'Skanowanie…' : 'Skanuj foldery'}</button></div>
      {!hub && <p>Import wymaga lokalnego Huba. Uruchom Centrum skrótem z pulpitu.</p>}
    </section>
    {blad && <p role="alert">{blad}</p>}
    <p role="status">{zajety ? 'Trwa operacja…' : komunikat}</p>
    {ostrzezenia.length > 0 && <section><h2>Pominięte foldery</h2><ul>{ostrzezenia.map((tekst) => <li key={tekst}>{tekst}</li>)}</ul></section>}
    {znalezione && <section aria-labelledby="podglad-importu">
      <NaglowekSekcji id="podglad-importu" tytul="Podgląd importu" opis={`Repozytoria: ${kandydaci.length}. Nowe: ${nowe.length}. Już w Centrum: ${kandydaci.length - nowe.length}.`} />
      {nowe.length > 0 && <div className="akcje-wpisu">
        <button className="przycisk-drugorzedny" disabled={zajety} onClick={() => nowe.forEach((kandydat) => zmien(kandydat, { zaznaczony: zaznaczone.length !== nowe.length }))}>{zaznaczone.length === nowe.length ? 'Odznacz wszystkie' : 'Zaznacz wszystkie nowe'}</button>
        <label>Status zaznaczonych <select value="" disabled={zajety || !zaznaczone.length} onChange={(zdarzenie) => zaznaczone.forEach((kandydat) => zmien(kandydat, { status: zdarzenie.target.value as Status }))}>
          <option value="">Ustaw…</option>{Object.entries(statusyProjektu).map(([klucz, etykieta]) => <option key={klucz} value={klucz}>{etykieta}</option>)}</select></label>
      </div>}
      {kandydaci.length === 0 ? <PustyStan>Nie znaleziono repozytoriów Git w podanych folderach.</PustyStan> : <ul className="lista-rekordow karty-projektow">{kandydaci.map((kandydat) => {
        const { glowne, istniejace } = kandydat;
        const w = wybor(kandydat);
        return <li key={kandydat.klucz}>
          <h3>{istniejace ? kandydat.nazwa : <label><input type="checkbox" checked={w.zaznaczony} disabled={zajety} onChange={(zdarzenie) => zmien(kandydat, { zaznaczony: zdarzenie.target.checked })} />{kandydat.nazwa}</label>}</h3>
          {istniejace && <p><EtykietaStatusu ton="sukces">Już w Centrum</EtykietaStatusu> <Link to={`/projekty/${istniejace.projektIds[0]}`}>Otwórz projekt</Link></p>}
          <p><code>{glowne.sciezka}</code></p>
          <p>{kandydat.adres ? <a href={kandydat.adres} target="_blank" rel="noreferrer">{kandydat.adres.replace(/^https?:\/\//, '')}</a> : 'Bez adresu zdalnego'}</p>
          <p><small>Główna gałąź: {glowne.glownaGalaz ?? 'nieustalona'} · teraz: {glowne.galaz ?? 'odłączony HEAD'} · {opisStanu(glowne)}</small><br />
            <small>Ostatni commit: {glowne.ostatniCommit ? formatujDate(glowne.ostatniCommit) : 'brak'}</small><br />
            <small>Technologie: {glowne.technologie.join(', ') || 'nie wykryto'}</small><br />
            <small>Dokumentacja: {glowne.dokumentacja.join(', ') || 'nie wykryto'}</small></p>
          {kandydat.inneKopie.length > 0 && <details><summary>Inne foldery tego repozytorium ({kandydat.inneKopie.length})</summary><ul>{kandydat.inneKopie.map((kopia) => <li key={kopia.sciezka}><small>{kopia.sciezka} · {kopia.galaz ?? 'odłączony HEAD'} · {opisStanu(kopia)}</small></li>)}</ul></details>}
          {!istniejace && w.zaznaczony && <fieldset disabled={zajety}>
            <label>Projekt docelowy <select value={w.projektId} onChange={(zdarzenie) => zmien(kandydat, { projektId: zdarzenie.target.value })}>
              <option value="">Nowy projekt</option>{dane.projekty.filter((projekt) => !projekt.zarchiwizowano).map((projekt) => <option key={projekt.id} value={projekt.id}>{projekt.nazwa}</option>)}</select></label>
            {!w.projektId && <><label>Nazwa projektu <input value={w.nazwa} onChange={(zdarzenie) => zmien(kandydat, { nazwa: zdarzenie.target.value })} /></label>
              <label>Status projektu <select value={w.status} onChange={(zdarzenie) => zmien(kandydat, { status: zdarzenie.target.value as Status })}>
                <option value="">Wybierz status</option>{Object.entries(statusyProjektu).map(([klucz, etykieta]) => <option key={klucz} value={klucz}>{etykieta}</option>)}</select></label></>}
          </fieldset>}
        </li>;
      })}</ul>}
      {nowe.length > 0 && <><button disabled={zajety || !zaznaczone.length || niepelne.length > 0} onClick={() => void importuj()}>Importuj zaznaczone ({zaznaczone.length})</button>
        {niepelne.length > 0 && <p>Wybierz status i nazwę: {niepelne.map((kandydat) => kandydat.nazwa).join(', ')}.</p>}</>}
    </section>}
  </>;
}
