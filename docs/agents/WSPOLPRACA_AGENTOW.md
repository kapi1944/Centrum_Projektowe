# Współpraca agentów

Przyjęte przez użytkownika 2026-12-31. Zasady skrócone są w [AGENTS.md](../../AGENTS.md); tu jest procedura. Dotyczy każdego wykonawcy: Claude Code, Codex, modeli lokalnych i przyszłych narzędzi. Kontrole kodu i format raportu: [PROCEDURY](../automatyzacja/PROCEDURY.md).

## Przebieg zadania

1. **Przegląd.** `git fetch origin`, potem `npm run zadania -- przeglad`. Polecenie czyta zadania ze wszystkich gałęzi lokalnych i origin, więc pokazuje też prace jeszcze niescalone i zajęte przez nie pliki.
2. **Rezerwacja.** Utwórz worktree i gałąź, dodaj `zadania/<ID>.json` ze statusem `W_TOKU`, zrób commit. Gdy pracują też agenci poza tym komputerem, wypchnij gałąź od razu; wtedy widzą rezerwację. Po commicie uruchom `przeglad` jeszcze raz: dopiero teraz porównuje Twój zakres z cudzymi. Przy kolizji nie zaczynaj.
   `git worktree add C:\GitHub\worktrees\<id> -b <agent>/<ID>-<zakres> origin/main`
3. **Praca** tylko w zarezerwowanych plikach. Nowy plik spoza zakresu wymaga najpierw rozszerzenia rezerwacji i ponownego przeglądu. Każdą zmianę statusu dopisz do `historia` z czasem.
4. **Kontrole i recenzja** według ryzyka.
5. **Zamknięcie.** Wpisz wyniki kryteriów i testów, recenzję, status `ZAKONCZONE` i scal PR po zielonym `quality`. `ZAKONCZONE` znaczy „gotowe do scalenia”; dowodem scalenia jest obecność pliku na `main`. Do tego czasu pliki pozostają zajęte. PR można otworzyć wcześniej, ale do zamknięcia zadania kontrola `zasady` będzie czerwona. Ukończonego zadania nie otwiera się ponownie: dalsza praca dostaje nowe ID.
6. **Sprzątanie.** Zdalną gałąź usuwa GitHub. Worktree usuń przez `git worktree remove <ścieżka>` bez `--force`: Git odmówi, gdy są niezapisane zmiany. Lokalną gałąź usuwa się wyłącznie przez `git branch -d`, które odmawia dla niescalonej. W Claude Code strażnik blokuje usuwanie gałęzi, więc robi to użytkownik.

Aplikację sprawdzaj przez `npm run dev:agent`: web na 5183, własny Hub na 3101 i osobny folder kopii. Nie sprawdzaj niczego na porcie 5173 ani 3001 użytkownika.

Obszary wspólne to zależności npm (każdy `package.json`), konfiguracja globalna (`.github`, `.claude`, `.agents`, `AGENTS.md`, `CLAUDE.md`), schemat danych i `packages/contracts`. Zajmuje je naraz jedno zadanie i musi wymienić taki plik w zakresie wprost; samo `apps/hub/**` nie wystarcza do zmiany `apps/hub/package.json`.

Zadania niezależne (rozłączne zakresy, brak zależności) prowadź równolegle. Zadanie zależne startuje dopiero, gdy poprzednie ma `ZAKONCZONE` i jest na `main`.

## Plik zadania

Jeden plik na zadanie, więc agenci nie edytują wspólnego rejestru. Pola sprawdza `skrypty/zadania.mjs`; przykłady są w [zadania/](../../zadania/).

| Pole | Znaczenie |
| --- | --- |
| `id`, `tytul`, `status`, `ryzyko` | status: `PLANOWANE`, `W_TOKU`, `RECENZJA`, `ZABLOKOWANE`, `ZAKONCZONE`, `ANULOWANE` |
| `wykonawca` | `agent` (np. `claude-code`, `codex`), `rola`, opcjonalnie `model` |
| `galaz`, `zakres` | rezerwacja: `ścieżka/pliku` albo `katalog/**`; obowiązuje w stanach `W_TOKU`, `RECENZJA`, `ZABLOKOWANE` oraz `ZAKONCZONE` do scalenia |
| `zaleznosci` | id zadań, które muszą być ukończone wcześniej |
| `warunkiRozpoczecia`, `warunkiZakonczenia` | krótkie zdania |
| `kryteriaOdbioru`, `testy` | `opis`, `wynik` (`PASS`, `FAIL`, `BLOCKED`, `NOT_TESTED`), opcjonalnie `dowod` |
| `recenzja` | `recenzent`, `wynik`, `dowod`; wymagana dla R2 i R3 |
| `zgodaUzytkownika` | wymagana dla R3 |
| `blokady`, `decyzje`, `nastepneKroki`, `commity`, `pr`, `historia` | dane widoku „Zadania agentów” w Centrum |

`npm run zadania -- przeglad --json` zwraca całość jako JSON. Centrum pokazuje te same dane na ekranie „Zadania agentów” (`/agenci`): Hub czyta pliki ze wszystkich gałęzi przez Git, według tych samych reguł z `skrypty/zadania.mjs`, bez uruchamiania kodu czytanego repozytorium. Zmian bez commitu nie widać. [PUNKT_WZNOWIENIA](PUNKT_WZNOWIENIA.md) pozostaje opisem dla człowieka i aktualizuje go koordynator etapu, nie każdy agent.

## Poziomy ryzyka

| Poziom | Przykłady | Kontrole | Recenzja | Zgoda użytkownika |
| --- | --- | --- | --- | --- |
| **R0** | dokumentacja, opisy | odnośniki, `quality` | nie | stała |
| **R1** | drobna zmiana funkcji, launcher, tekst w UI | lint, typy, testy, build, test zmienionego zachowania | własny przegląd diffu | stała |
| **R2** | nowy ekran, endpoint, integracja, CI, wspólny kontrakt | jak R1 + testy integracyjne i regresji + próba w przeglądarce | inny agent, najlepiej innego dostawcy | stała, jeśli zakres jest zatwierdzony |
| **R3** | migracja lub usuwanie danych, uprawnienia, sekrety, operacje destrukcyjne | jak R2 + test przywrócenia danych i plan wycofania | inny dostawca albo użytkownik | osobna, zapisana w zadaniu |

W razie wątpliwości wybierz wyższy poziom. Recenzent dostaje diff i kryteria, nie wnioski autora. Uwagi autor poprawia albo odrzuca z uzasadnieniem w PR.

**Gdy drugi dostawca jest niedostępny:** R2 może zrecenzować subagent tego samego dostawcy w świeżym kontekście, tylko do odczytu; wpisz to wprost jako recenzenta (np. `claude-subagent`) i dołóż test regresji dla każdej uwagi. R3 czeka ze statusem `ZABLOKOWANE` albo recenzuje je użytkownik.

## Co jest egzekwowane, a co jest umową

| Zabezpieczenie | Siła | Obejmuje |
| --- | --- | --- |
| `quality`: lint, typy, testy, build | technicznie w CI; reguła `main` blokuje scalenie bez zielonego wyniku | wszystkich |
| `quality`: poprawność zadań, zmiany PR w rezerwacji, wpis o recenzji R2/R3 | technicznie w CI, jak wyżej; sprawdza zapis, nie prawdziwość recenzji | wszystkich |
| Skanowanie sekretów i blokada push z sekretem | technicznie na GitHubie (włączone) | wszystkich |
| Reguła gałęzi `main` „Ochrona main” | technicznie na GitHubie (włączona 2026-12-31), bez wyjątków także dla właściciela | wszystkich |
| Strażnik poleceń i `permissions.deny` w `.claude/` | technicznie, ale tylko w Claude Code; wyrażenia regularne, nie piaskownica | Claude Code |
| Piaskownica i zatwierdzanie poleceń Codexa | technicznie, według lokalnej konfiguracji użytkownika poza repozytorium | Codex |
| Worktree | rozdziela pliki robocze; nie blokuje zapisu poza katalogiem | wszystkich |
| Dziennik: `historia` zadania, commity, PR, artefakty CI | zapis, niczego nie blokuje | wszystkich |
| Główny katalog na `main`, przegląd kolizji przed startem, PUNKT_WZNOWIENIA | **tylko umowa** | wszystkich |

Sekrety nie trafiają do repozytorium, zadań ani logów. Repozytorium jest publiczne, także pliki `zadania/`: nie wpisuj tam prywatnych treści.

### Reguła `main`

Wymagany pull request (0 zatwierdzeń, bo właściciel nie może zatwierdzić własnego PR) i zielona kontrola `quality` z GitHub Actions; zablokowane wymuszony push i usunięcie gałęzi. Reguła celowo nie wymaga gałęzi aktualnej względem `main`, bo każde scalenie zmuszałoby pozostałe PR do ponownego CI. Dlatego po scaleniu innego PR ze stykającym się zakresem dołącz `main` do gałęzi i powtórz kontrole. Zmiana reguły to zmiana ustawień repozytorium i wymaga decyzji użytkownika.
