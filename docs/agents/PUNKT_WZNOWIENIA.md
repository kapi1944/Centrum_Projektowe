# Punkt wznowienia

Jedna aktualna wersja; nadpisuje ją skill `/pakiet-kontekstu`. Historię ma Git.

## Data i SHA
2026-12-18. Gałąź `main`, HEAD `4a2897c` (commit tego punktu; kod jak w `b306b67`) = `origin/main` po `git push`. Drzewo robocze czyste (przed zapisem tego pliku), stash pusty.

## Gdzie jesteśmy
- P2 (agenci i skille Claude Code) na `main` (`3ddf067`, `c48e720`).
- P3 „Sprawdź stan projektu” na `main` (PR #2, scalenie `ee67f1e`). Opis: [PROJECT_SNAPSHOT](../v2/PROJECT_SNAPSHOT.md).
- P5 rdzeń logiki bramek etapu na `main` (PR #3, commit `8a5a57b` o tytule „WIP: kopia niezapisanych zmian…”). Czysta logika `apps/web/src/domain/bramkiEtapu.ts` + test, bez zapisu i UI. Opis: [STAGE_GATES](../v2/STAGE_GATES.md).
- Od `8a5a57b`: uruchamianie jednym kliknięciem na Windows (PR #4, `b8ff623`), aktualizacja dokumentów stanu (`9268372`), odczyt lokalnych repozytoriów przez Hub (`d4b5600`), leśna paleta z bursztynowym CTA (`7678e6a`), wykończenie interfejsu (`b306b67`).
- Gałęzie poza `main` (lokalna `claude/agenci-i-skille-01`, zdalne `claude/p3-sprawdz-stan-01`, `codex/ux-rescue-01`, `feat/uruchamianie-jednym-kliknieciem`) — stan względem `main` niezweryfikowany w tej sesji (poprzednio bez commitów spoza `main`).

## Zweryfikowane (z dowodem)
- Odbiór lokalny `b306b67` (2026-12-18, `qa-regression`, `npm.cmd run …`, Node v24.16.0): lint (`--max-warnings 0`) PASS; typecheck PASS; test PASS — web 345/345 w 32 plikach, Hub 12/12; build PASS. Drzewo czyste po kontrolach, lockfile bez zmian.
- Zdalne CI `Quality` (`gh run`, 2026-12-18): success dla `b306b67` (run 49539274009) i dla `4a2897c` (run 50257413307, job `quality`). Dotyczy tylko tych SHA.
- Kod otwiera IndexedDB w wersji 8 (`repozytoriumIndexedDb.ts:24`), zgodnie z README (stan z 2026-12-11).

## Etap 1 — odbiór Centrum (2026-12-29)
- Launcher Windows (`-TylkoSerwer`): web 200 i Hub startują; odczyt repozytorium z dozwolonego origin działa, obcy origin 403.
- Znalezione i poprawione: Hub uruchamiał programy z konfiguracji czytanego repozytorium; ekran „Korekty” wystawał 64 px na 390 px; za słaby kontrast przycisku archiwizacji.
- 9 tras na 1440 i 390 px (syntetyczny projekt, przeglądarka wbudowana). Kontrole: lint, typecheck, build PASS; web 345/345, Hub 13/13.
- Niesprawdzone: dwuklik w `Centrum.vbs` z okienkiem postępu i oknem Edge, pierwszy start z `npm ci`, ekrany z dużą ilością danych.
- Odłożone: odnośniki tekstowe o wysokości 21–22 px; launcher nie restartuje działającego Huba po aktualizacji kodu.

## Niezweryfikowane
- Wygląd i interakcje UI po zmianie palety i wykończenia w prawdziwej przeglądarce (jsdom tego nie dowodzi).
- Uruchamianie jednym kliknięciem na Windows (skrypty, start Huba i web) oraz odczyt lokalnych repozytoriów przez Hub na rzeczywistych katalogach; nieznane, czy testy pokrywają skrypty Windows.
- IndexedDB na prawdziwych danych użytkownika (tylko `fake-indexeddb`, zgodnie z zakazem).
- Przegląd `security-privacy-reviewer` dla odczytu lokalnych katalogów przez Hub — nie uruchamiany.
- Ochrona gałęzi `main` w publicznym repo; E5 (headless) i E6 (menu `/`) agentów; koszt tokenów.

## Decyzje użytkownika
- 2026-11-29 (P3, P5): karta projektu, raport + prompt; w P5 „tylko użytkownik zatwierdza”, zapis i UI osobno.
- 2026-12-11: zgoda na aktualizację dokumentów stanu („Tak, uaktualnij”). Brak zapisanego odbioru P5 przez użytkownika.
- 2026-12-18: zgoda na odbiór jakości („tak, uruchom odbiór jakości”) i na aktualizację tego punktu („tak, uaktualnij punkt wznowienia”).

- 2026-12-18, ankieta [runda 1](../ankiety/decyzje/runda-1.md): najpierw obejrzeć i dopracować Centrum (wygląd, Windows); stack Copilota = React + Vite + TS + lokalny Node + SQLite; oryginał 22 kryteriów mentora dostarczony (Google Doc poza repo); usunąć wszystkie scalone gałęzie (wykonanie po potwierdzeniu); ochrona `main` — skłania się ku wymaganemu `Quality`, obawia się uciążliwości PR i kosztu tokenów; odbiór P5 po wyjaśnieniu prostym językiem.

## Otwarte pytania
- Odbiór P5 (rdzeń): użytkownik chce najpierw wyjaśnienia prostym językiem; odbiór niezapisany.
- Ochrona `main`: wariant bez uciążliwości PR (np. tylko blokada force-push) albo wymagany `Quality`.
- Wykonanie usunięcia scalonych gałęzi (lokalne i zdalne) — czeka na potwierdzenie.
- Pozycje R1–R4 ankiety („ręczne sprawdzenia”) bez zapisanej decyzji; kierunek „najpierw dopracować Centrum” sugeruje R1–R3.
- Zakres dalszego P5 (zapis, IndexedDB, ekran bramek) i start C0 — po ręcznym odbiorze Centrum.
- [ROADMAPA](ROADMAPA_EKOSYSTEMU.md), „Lista decyzji dla człowieka”.

## Następny krok (propozycja)
Ręczny odbiór UI i uruchomienia na Windows (przeglądarka, syntetyczne dane); potem odbiór P5 i decyzja: P5 zapis i UI albo C0 (stack Copilota, kryteria mentora).
