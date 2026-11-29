# Punkt wznowienia

Jedna aktualna wersja; nadpisuje ją skill `/pakiet-kontekstu`. Historię ma Git.

## Data i SHA
2026-11-29. Gałąź `claude/p3-sprawdz-stan-01` od `origin/main` `c48e720`. Zmiany P3 w drzewie roboczym, **niezacommitowane**.

## Gdzie jesteśmy
- Agenci i skille Claude Code (P2) są na `origin/main` (`3ddf067`, utwardzenie `c48e720`; sprawdzone `git ls-remote`).
- P3 „Sprawdź stan projektu” zaimplementowane lokalnie: sekcja na karcie projektu, raport z danych lokalnych, „Odśwież z GitHub” po kliknięciu, kopiowane polecenie `/audyt-repo`. Opis: [PROJECT_SNAPSHOT](../v2/PROJECT_SNAPSHOT.md).

## Zweryfikowane (2026-11-29, drzewo robocze)
lint, typecheck, build — exit 0; test: 308/308 (30 plików), w tym 6 testów domeny i 4 testy UI P3. Błąd po drodze: pierwszy pełny przebieg miał 3 testy padające (limit 1 s `findBy` pod obciążeniem po dociągnięciu klienta GitHub do karty projektu); naprawione importem dynamicznym przy kliknięciu.

## Niezweryfikowane
Wygląd i obsługa w przeglądarce (brak próby ręcznej); zdalne CI; E5 (headless) i E6 (menu `/`) agentów; pomiar kosztu tokenów.

## Decyzje użytkownika
P3: karta projektu, raport + prompt, dane lokalne + odświeżenie GitHub, poprawa dokumentów. Brak zgody na `commit`, `push`, `merge` w tym etapie.

## Otwarte pytania
[ROADMAPA](ROADMAPA_EKOSYSTEMU.md), „Lista decyzji dla człowieka”. Odłożone: router modeli i nakładu, równoległe zadania z weryfikacją krzyżową, silnik decyzji Jev (niezweryfikowany).

## Następny krok (propozycja)
Przegląd P3, zgoda na commit i PR do `main`; potem C0 (stack Copilota, kryteria mentora) albo P5 (Stage Gates).
