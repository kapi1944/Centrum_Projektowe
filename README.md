# Centrum Projektowe 2.0

Prywatna pamięć projektowa: projekty, oryginalne wpisy, ustalenia i realizacja. **Premium Dark Glassplate 2.0** to pełne, ciemne powierzchnie, czytelna typografia, interaktywne kafelki i responsywna nawigacja. Stan na 2026-11-01: UX Rescue 01 — projekty na pierwszym planie, wyszukiwanie, aktualny etap, następny krok i bezpośredni dostęp do GitHub. Zachowano funkcje R2/R3.

## Uruchomienie

Wymagany Node.js 24 LTS i npm. Komendy wykonuj z katalogu głównego; na Windows można używać `npm.cmd`.

```sh
npm ci
npm run dev
```

Zachowaj dotychczasowy protokół, host i port aplikacji. Inny origin oznacza osobną bazę przeglądarki. Hosting statyczny musi przekierowywać trasy, np. `/inbox`, do `index.html`.

### Uruchomienie jednym kliknięciem (Windows)

Bez konsoli i bez instalatorów: dwuklik w `uruchom\Centrum.vbs` (lub w skrót z Pulpitu) uruchamia aplikację pod adresem `http://127.0.0.1:5173` (ten sam origin, w którym są dane IndexedDB), więc dane zostają. Przy każdym starcie launcher sprawdza, czy kod jest nowszy od zbudowanej wersji, i sam buduje ją ponownie. Pierwszy start wykonuje `npm ci`. Błędy pokazuje okienko, a szczegóły trafiają do `uruchom\centrum.log`.

```powershell
powershell -ExecutionPolicy Bypass -File uruchom\zainstaluj-skroty.ps1             # skrót na Pulpicie i zatrzymywanie w menu Start
powershell -ExecutionPolicy Bypass -File uruchom\zainstaluj-skroty.ps1 -Autostart  # + serwer startuje po zalogowaniu
```

- **Zatrzymanie:** `uruchom\Zatrzymaj.vbs` lub „Zatrzymaj Centrum Projektowe” w menu Start. Kończy tylko serwer aplikacji i Hub uruchomione z tego katalogu; dane w przeglądarce zostają. Zamknięcie okna aplikacji nie zatrzymuje serwerów.
- **Ponowne kliknięcie** otwiera okno działającej aplikacji bez dodatkowych procesów. Hub starszy niż jego źródła jest przy tym uruchamiany ponownie.
- **Zajęty port 5173:** launcher podaje nazwę i PID obcego programu, nie zamyka go i nie zmienia portu, bo inny port oznacza inną, pustą bazę. Zajęty port Huba (3001) nie blokuje aplikacji; informacja trafia do dziennika.
- **Dziennik** `uruchom\centrum.log` zapisuje gałąź i commit oraz ostrzega, gdy nie jest to `main`. Po przekroczeniu 1 MB przechodzi do `centrum.log.1`.
- **Testy launchera:** `-TylkoSerwer -Cicho -Port 5273 -PortHuba 3101` (bez okien, na osobnych portach), a dla skrótów `-KatalogDocelowy <folder>`.

## Bieżący zakres

- Start z przeglądem wszystkich projektów od pierwszego otwarcia, wyszukiwaniem, filtrami, aktualnym etapem, następnym krokiem, blokadami i skrótem GitHub na kafelku. Zachowano metryki, kontynuację pracy, uwagi, oś czasu i szybkie działania.
- Projekty: tworzenie, edycja, archiwizacja i przywracanie, historia, obszary, etapy, elementy pracy, pytania i blokady.
- Skrzynka: zachowany oryginał, analizy regułowe, weryfikacja, przebiegi i osobno zatwierdzane zastosowanie. Analiza nie jest decyzją ani obiektywną prawdą.
- Ustalenia i analiza wpływu; korekty, propozycje zmian i rewizje planu wymagające zatwierdzenia.
- „Zadania agentów”: kto nad czym pracuje w lokalnych repozytoriach projektów, z postępem kryteriów, blokadami, decyzjami, recenzją i PR.
- „Wymaga uwagi”: projekcja rzeczywistych danych, filtry projektu, typu i wagi, odnośniki do źródeł.
- Repozytoria projektu, dowody, migawki, generator kontekstu oraz istniejący ręcznie uruchamiany odczyt publicznego GitHub. R1 nie dodaje integracji ani automatyzacji.
- Import projektów z dysku: skan folderów z repozytoriami Git, podgląd i wybór; status projektu wybiera użytkownik.
- Automatyczne kopie na dysku po uruchomieniu i po każdej zmianie oraz przywracanie z nich. Nadal działa ręczny eksport, sprawdzenie, scalanie i atomowe zastąpienie.
- Zwijany sidebar, kontekstowe moduły projektu, górny pasek i menu mobilne. Wszystkie wcześniejsze trasy zachowane.

## Dane i prywatność

IndexedDB **v8**, **19 magazynów**, backup **v5** z obsługą importu v1–v4. R1 nie zmienia schematu, formatu kopii ani reguł domenowych. Dane są przypisane do przeglądarki, profilu i originu. Usunięcie danych witryny usuwa także projekty i historię. Gdy działa Hub, aplikacja sama zapisuje kopie w `%USERPROFILE%\CentrumProjektowe\kopie`; stan, przywracanie i ręczny eksport są na ekranie „Dane i kopie zapasowe” (`/dane`). Pliki zawierają jawne prywatne treści i leżą na tym samym dysku, więc co jakiś czas skopiuj ten folder na inny nośnik.

Brak kont, szyfrowania, automatycznej synchronizacji między kartami i service workera. Dane projektowe są lokalne; istniejący odczyt publicznego GitHub wykonuje zapytania sieciowe na żądanie. Hub nie wysyła danych do sieci i odpowiada tylko aplikacji z `http://127.0.0.1:5173`. Odczytuje stan lokalnych repozytoriów Git ([ADR 0008](docs/adr/0008-lokalny-odczyt-git-przez-hub.md)), skanuje wskazane foldery i zapisuje kopie eksportu ([ADR 0009](docs/adr/0009-kopie-lokalne-i-skan-przez-hub.md)).

## Workspaces i weryfikacja

`apps/web`: React, TypeScript, Vite, React Router, domena i IndexedDB. `apps/hub`: `GET /health` z `status`, `version`, `timestamp` (domyślnie `http://127.0.0.1:3001/health`, opcjonalny `PORT`). `packages/contracts`, `packages/integration-sdk` i `packages/domain` zawierają istniejące kontrakty i typy. Komponenty wizualne pozostają lokalnie w web; `packages/ui` i `packages/testing` są zarezerwowane.

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run preview
```

`npm run dev:agent` uruchamia odizolowane środowisko do prac i testów: web na porcie 5183, Hub na 3101 i osobny folder kopii. Aplikacja użytkownika (5173, 3001) pozostaje nietknięta.

Build web zawiera również kontrolę TypeScript. `npm run dev:hub` uruchamia Hub; po buildzie użyj `npm start --workspace=@centrum-projektowe/hub`. Testy jsdom/fake-indexeddb nie zastępują walidacji na urządzeniu fizycznym.

## Dokumentacja

- [Instrukcje agentów](AGENTS.md), [wspólne procedury rozwoju](docs/automatyzacja/PROCEDURY.md) i [audyt A0 oraz plan A1–A9](docs/automatyzacja/A0_AUDYT_I_PLAN.md); aktualny [audyt CP-00 i plan etapów](docs/automatyzacja/CP-00_AUDYT_I_PLAN.md) oraz [współpraca agentów](docs/agents/WSPOLPRACA_AGENTOW.md)
- [UX Rescue 01: interfejs, naprawy i pełny odbiór](docs/v2/UX_RESCUE_01.md)
- [R2: pulpit, zakres metryk i weryfikacja](docs/v2/R2_DASHBOARD.md)
- [R3: GitHub Intelligence, kontrakty, API i weryfikacja](docs/v2/R3_GITHUB_INTELLIGENCE.md)
- [R0 FINAL + R1: zakres, zależności i weryfikacja](docs/v2/R0_FINAL_R1.md)
- [Glassplate Solid: tokeny i komponenty](docs/ui/README.md)
- [Zgodność danych i historia migracji](docs/v2/COMPATIBILITY.md)
- [Odczyt GitHub](docs/v2/GITHUB_INTEGRATION.md)
- [Archiwalne README etapów 0–6](docs/archive/README_PRZED_R1.md)
- [Architektura i wcześniejsze decyzje](docs/ARCHITECTURE.md), [model](docs/DOMAIN_MODEL.md), [roadmapa](docs/ROADMAP.md)

Starsze dokumenty pozostają archiwum decyzji i kolejnych etapów. Przy rozbieżności opis bieżącego stanu znajduje się tutaj i w dokumentacji R0/R1 oraz zgodności.
