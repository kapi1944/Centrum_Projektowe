import type { DaneKopii } from './kopieZapasowe';
import type { Projekt } from './modele';
import type { ObrazProjektu } from './stanProjektu';
import { ostatniaMigawka, stanyWeryfikacji, zrodlaObserwacji } from './kontekstRepozytorium';
import { ostatniOdczytGitHub } from './inteligencjaGitHub';
import { statusyWorkflow } from './synchronizacjaGitHub';

// Dane starsze niż doba są oznaczane jako nieaktualne (ta sama granica co status połączenia GitHub).
export const PROG_NIEAKTUALNOSCI_MS = 86_400_000;

export interface WierszRepozytoriumRaportu {
  repoId: string; nazwa: string; dostawca: string; adres?: string; galaz?: string; commitSha?: string;
  zaobserwowano?: string; wiekGodzin?: number; nieaktualne: boolean;
  zrodlo?: keyof typeof zrodlaObserwacji; weryfikacja?: keyof typeof stanyWeryfikacji;
  statusCi?: keyof typeof statusyWorkflow; ciPobrano?: string; ostrzezenia: string[];
}
export interface RaportStanuProjektu {
  projektId: string; nazwaProjektu: string; wygenerowano: string; stanDanychNa: string; podsumowanie: string; nastepnyKrok: string;
  liczby: { blokery: number; otwartePytania: number; aktualnaPraca: number; uwaga: number; uwagaWysoka: number };
  repozytoria: WierszRepozytoriumRaportu[]; braki: string[];
}

// Czysta projekcja istniejących danych lokalnych: bez zapisu, bez sieci, bez interpretacji treści.
export function zbudujRaportStanuProjektu(dane: DaneKopii, projekt: Projekt, obraz: ObrazProjektu | undefined, wygenerowano: string): RaportStanuProjektu {
  const teraz = Date.parse(wygenerowano);
  const braki: string[] = [];
  const repozytoria = dane.polaczeniaRepozytoriow.filter((repo) => repo.projektIds.includes(projekt.id)).map((repo): WierszRepozytoriumRaportu => {
    const migawka = ostatniaMigawka(dane, repo.id);
    const workflow = ostatniOdczytGitHub(dane, repo.id)?.github?.inteligencja?.workflow;
    const wiek = migawka ? teraz - Date.parse(migawka.zaobserwowano) : undefined;
    if (!migawka) braki.push(`Brak obserwacji repozytorium „${repo.nazwa}”.`);
    return {
      repoId: repo.id, nazwa: repo.nazwa, dostawca: repo.dostawca,
      ...(repo.adresZdalny ? { adres: repo.adresZdalny } : {}),
      ...(migawka ? { galaz: migawka.galaz, zaobserwowano: migawka.zaobserwowano, zrodlo: migawka.zrodlo, weryfikacja: migawka.weryfikacja } : {}),
      ...(migawka?.commitSha ? { commitSha: migawka.commitSha } : {}),
      ...(wiek !== undefined ? { wiekGodzin: Math.max(0, Math.floor(wiek / 3_600_000)) } : {}),
      nieaktualne: !migawka || (wiek ?? 0) > PROG_NIEAKTUALNOSCI_MS,
      ...(workflow?.rekordy[0] ? { statusCi: workflow.rekordy[0].status, ciPobrano: workflow.pobrano } : {}),
      ostrzezenia: migawka?.ostrzezenia ?? [],
    };
  });
  if (!repozytoria.length) braki.push('Brak powiązanych repozytoriów.');
  if (!obraz) braki.push('Brak obrazu stanu projektu.');
  const nastepnyKrok = projekt.nastepnyKrok.trim() || obraz?.migawka.sugerowaneDzialania[0]?.tytul || '';
  if (!nastepnyKrok) braki.push('Brak następnego kroku.');
  const uwaga = obraz?.uwaga ?? [];
  return {
    projektId: projekt.id, nazwaProjektu: projekt.nazwa, wygenerowano,
    stanDanychNa: obraz?.migawka.wygenerowano ?? projekt.zaktualizowano,
    podsumowanie: projekt.podsumowanieAktualnegoStanu.trim(), nastepnyKrok,
    liczby: {
      blokery: obraz?.migawka.blokery.length ?? 0, otwartePytania: obraz?.migawka.otwartePytania.length ?? 0,
      aktualnaPraca: obraz?.migawka.aktualnaPraca.length ?? 0, uwaga: uwaga.length,
      uwagaWysoka: uwaga.filter((element) => element.waga === 'HIGH' || element.waga === 'CRITICAL').length,
    },
    repozytoria, braki,
  };
}

function opisWieku(wiersz: WierszRepozytoriumRaportu): string {
  if (wiersz.zaobserwowano === undefined) return 'brak obserwacji';
  const wiek = wiersz.wiekGodzin! < 48 ? `${wiersz.wiekGodzin} h` : `${Math.floor(wiersz.wiekGodzin! / 24)} dni`;
  return `${wiersz.zaobserwowano} (${wiek} temu${wiersz.nieaktualne ? ', NIEAKTUALNE' : ''})`;
}

export function raportJakoMarkdown(raport: RaportStanuProjektu): string {
  const wiersze = raport.repozytoria.map((repo) => `- ${repo.nazwa} (${repo.dostawca}): gałąź ${repo.galaz ?? 'nieznana'}, SHA ${repo.commitSha ?? 'nieznany'}, obserwacja ${opisWieku(repo)}`
    + `${repo.weryfikacja ? `, ${stanyWeryfikacji[repo.weryfikacja]}` : ''}${repo.statusCi ? `, ostatni workflow: ${statusyWorkflow[repo.statusCi]}` : ''}`);
  return [
    `# Stan projektu: ${raport.nazwaProjektu}`, '',
    `Raport wygenerowano: ${raport.wygenerowano}. Dane domenowe z: ${raport.stanDanychNa}.`, '',
    `Podsumowanie: ${raport.podsumowanie || 'brak'}`, `Następny krok: ${raport.nastepnyKrok || 'brak'}`, '',
    `Blokery: ${raport.liczby.blokery} · otwarte pytania: ${raport.liczby.otwartePytania} · aktualna praca: ${raport.liczby.aktualnaPraca} · wymaga uwagi: ${raport.liczby.uwaga} (w tym wysokie/krytyczne: ${raport.liczby.uwagaWysoka})`, '',
    '## Repozytoria', ...(wiersze.length ? wiersze : ['- brak']), '',
    '## Braki w danych', ...(raport.braki.length ? raport.braki.map((brak) => `- ${brak}`) : ['- brak']), '',
    'Uwaga: to projekcja zapisanych danych lokalnych. Status CI opisuje tylko dane uruchomienie workflow i nie dowodzi poprawności ani wdrożenia.',
  ].join('\n');
}

// Gotowe polecenie do wklejenia w Claude Code (skill /audyt-repo). Zawiera wyłącznie dane techniczne repozytorium, bez notatek i treści wpisów.
export function polecenieAudytuRepozytorium(raport: RaportStanuProjektu, repoId?: string): string {
  const repo = raport.repozytoria.find((wiersz) => wiersz.repoId === repoId) ?? raport.repozytoria[0];
  if (!repo) return `/audyt-repo\nProjekt „${raport.nazwaProjektu}” nie ma zapisanego repozytorium w Centrum. Ustal stan repozytorium w bieżącym katalogu i zwróć raport faktów ze źródłami.`;
  return [
    '/audyt-repo',
    `Projekt: ${raport.nazwaProjektu}. Repozytorium: ${repo.nazwa}${repo.adres ? ` (${repo.adres})` : ''}.`,
    `Ostatnia znana obserwacja w Centrum: gałąź ${repo.galaz ?? 'nieznana'}, SHA ${repo.commitSha ?? 'nieznany'}, ${opisWieku(repo)}.`,
    'Ustal rzeczywisty stan (git status, HEAD względem origin, ostatnie commity, testy/CI) i porównaj go z powyższą obserwacją. Zwróć raport faktów ze źródłami; nic nie zmieniaj.',
  ].join('\n');
}
