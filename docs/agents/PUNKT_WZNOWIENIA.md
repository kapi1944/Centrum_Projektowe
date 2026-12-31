# Punkt wznowienia

Jedna aktualna wersja; nadpisuje ją skill `/pakiet-kontekstu`. Historię ma Git.

## Data i SHA
2026-12-29. Centrum: kod jak w `cf2dc30` (`main` = `origin/main` przed commitem tego punktu). [Osobisty_Copilot](https://github.com/kapi1944/Osobisty_Copilot): `main` = `9d24387`.

## Gdzie jesteśmy
- Centrum: P2, P3 i rdzeń P5 (bramki etapu, bez zapisu i UI) na `main`. Etap 1 odbioru scalony (PR #8).
- Copilot, osobne repozytorium: C0 fundament (PR #1), C1 katalog produktów (PR #2), C2 oceny, lista kontrolna, cena minimalna i ręczne TOP 10 (PR #3). C3 paczka dla mentora (PR #4) — plan 00–03 wykonany.
- Własne 22 kryteria są tylko lokalnie w `dane/kryteria.local.json` (poza Gitem, bez kopii w repo).

## Zweryfikowane (z dowodem)
- Centrum, Etap 1: lint, typecheck, build PASS; web 345/345, Hub 13/13; 9 tras na 1440 i 390 px na syntetycznym projekcie. Hub nie uruchamia już programów z konfiguracji czytanego repozytorium (test regresyjny).
- Launcher Windows (`-TylkoSerwer`): web i Hub startują; obcy origin dostaje 403.
- Copilot `9d24387`: CI `quality` PASS na PR #4; lokalnie typecheck i build PASS, testy 9/9. Paczka dla mentora sprawdzona na 375 px na danych testowych. W przeglądarce na 375 px: ocena, zapis i dodanie do TOP 10 na bazie testowej.

## Niezweryfikowane
- Dwuklik w `Centrum.vbs` z okienkiem postępu i oknem Edge, pierwszy start z `npm ci`, ekrany z dużą ilością danych.
- Copilot: edycja, usuwanie i przywracanie z pliku nieklikane w przeglądarce; brak próby na prawdziwych produktach.
- Zdalne CI na `main` obu repozytoriów po ostatnich scaleniach.

## Decyzje użytkownika
- 2026-12-18, ankieta [runda 1](../ankiety/decyzje/runda-1.md): najpierw dopracować Centrum; stack Copilota React + Vite + TS + Node + SQLite; usunąć scalone gałęzie.
- 2026-12-28: stała zgoda na PR i scalanie po zielonych kontrolach (zapisana w AGENTS.md).
- 2026-12-29: model oceny Copilota zaakceptowany („tak”).
- 2026-12-29: odbiór rdzenia P5 — reguły bramek przyjęte („Przyjmuję reguły”). Nie obejmuje zgody na zapis danych ani ekran.

## Otwarte pytania
- P5, przed budową ekranu: jak stała zgoda na scalanie (AGENTS.md) ma się do bramki Publikacja.
- Ochrona `main`: sama blokada force-push albo wymagany `Quality`.
- Stare scalone gałęzie czekają na ręczne usunięcie przez użytkownika (strażnik blokuje agenta): zdalne `claude/p3-sprawdz-stan-01`, `codex/ux-rescue-01`, `docs/decyzje-ankiety-r1`, `feat/uruchamianie-jednym-kliknieciem`; lokalne `claude/agenci-i-skille-01`, `claude/p3-sprawdz-stan-01`, `codex/ux-rescue-01`.
- Odłożone w Centrum: odnośniki tekstowe 21–22 px; launcher nie restartuje działającego Huba po aktualizacji.
- Copilot: import CSV nie powstał; publiczne repo zawiera PDF i ZIP z dokumentacją, nieprzejrzane pod kątem prywatnych danych.

## Następny krok (propozycja)
Próba Copilota na prawdziwych produktach (50 kandydatów, TOP 10, raport); poprawki po próbie. Potem P5 (zapis i ekran bramek) albo etapy v2 Copilota.
