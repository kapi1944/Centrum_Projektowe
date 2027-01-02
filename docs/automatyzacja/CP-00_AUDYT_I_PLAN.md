# CP-00: audyt funkcji i plan do stanu docelowego

Stan na 2026-12-31. Audyt obejmuje kod z `d77bd80` oraz zmiany CP-00.1–CP-00.4. Status 🟢 oznacza kod, ekran i testy; nie oznacza prób na wszystkich danych użytkownika.

🟢 zaimplementowana i zweryfikowana · 🟡 częściowo · 🔵 przygotowany fundament · ⚪ brak · 🔴 błąd lub blokada · ❔ wymaga decyzji

## Zarządzanie projektami

| Funkcja | Stan | Czego brakuje |
| --- | --- | --- |
| Dashboard | 🟢 | Postępu procentowego |
| Zadania | 🟢 | Terminów i wspólnej listy z wielu projektów |
| Skrzynka | 🟢 | Analizy przez model AI; działa regułowa |
| Rejestr i import z dysku | 🟢 | — (przywracanie z archiwum od CP-01) |
| Statusy | 🟢 | — (jeden kolor na wszystkich ekranach od CP-01) |
| Plan | 🟡 | Planu jako osobnego rekordu z rewizją i zgodą |
| Historia | 🟡 | Zdarzeń etapów i obszarów |
| Priorytety | 🟡 | Priorytetu projektu |
| Zależności, plany rozwojowe i wdrożeniowe | 🔵 | Zapisu i ekranu; typy są w `domain/bramkiEtapu.ts` |
| Mapa gałęzi i commitów, paski postępu | ⚪ | Rodziców commitów w modelu, definicji postępu, komponentów |

## Zarządzanie etapami

| Funkcja | Stan | Czego brakuje |
| --- | --- | --- |
| Etapy | 🟡 | Podetapów |
| Kryteria odbioru, bramki jakościowe i decyzyjne | 🔵 | Zapisu i ekranu; reguły istnieją i mają testy |
| Instrukcja dla kolejnego etapu | 🔵 | Generatora z zakresem, plikami, kryteriami i kontrolami |
| Wstrzymanie po błędzie | 🔵 | Przebiegu, który można zatrzymać |
| Ponawianie, naprawa, wznawianie | ⚪ | Modelu przebiegu i prób |

## Agenci AI

| Funkcja | Stan | Czego brakuje |
| --- | --- | --- |
| Rezerwacje, role, praca równoległa | 🟡 | Widok „Zadania agentów” od CP-06; przydzielania z aplikacji |
| Przekazywanie kontekstu | 🟡 | Etapów i kryteriów w pakiecie; kopiowanie jest ręczne |
| Rejestr agentów, przydzielanie, dostępność | ⚪ | Magazynu, ekranu i sondy dostępności |
| Dobór modeli, limity i koszty, zastępowanie agenta | ⚪ | Reguł, pomiaru i przebiegów. Zasada zastępstwa recenzenta jest spisana w [WSPOLPRACA_AGENTOW](../agents/WSPOLPRACA_AGENTOW.md) |

## Git i GitHub

| Funkcja | Stan | Czego brakuje |
| --- | --- | --- |
| Repozytoria publiczne | 🟢 | Odświeżania bez kliknięcia |
| Kopia lokalna, także repozytorium prywatnego | 🟢 | — |
| Repozytoria prywatne na GitHubie | ⚪ | Uwierzytelnienia po stronie Huba |
| Gałęzie, commity, PR, Actions | 🟡 | Innych gałęzi, recenzji, szczegółów zadań CI |
| Automatyczna kontrola jakości | 🟢 | — (reguła `main` włączona 2026-12-31) |
| Planowanie scalania | 🔵 | Kolejności i wykrywania konfliktów |
| Publikacja i sprzątanie z aplikacji | ⚪ | Operacji zapisu; robią to agenci przez `gh` |
| Historia operacji i odzyskanie stanu | 🟡 | Historii operacji Git i agentów; dane aplikacji można odtworzyć z kopii |

## Infrastruktura i integracje

| Funkcja | Stan | Czego brakuje |
| --- | --- | --- |
| Automatyczne kopie i przywracanie | 🟢 | Kopii na innym nośniku |
| Synchronizacja, praca bez komputera domowego, dostęp z różnych urządzeń | ⚪ | Serwera danych i logowania |
| center.komodrop.pl | ⚪ | Decyzja: wrócić po CP-05; domena jeszcze nie istnieje w DNS |
| Claude Code | 🟡 | Uruchamiania i odbioru wyniku; jest kopiowane polecenie |
| Codex, przyszli agenci i modele | 🔵 | Adaptera |
| Ogarniacz, Osobisty Copilot | ⚪ | Uzgodnionego kontraktu danych. Ogarniacza można już prowadzić jako projekt |
| Razer Stream Controller | ⚪ | W Control Hub jest akcja otwierająca Centrum; bez próby na urządzeniu |

## Wygląd

| Element | Stan | Czego brakuje |
| --- | --- | --- |
| Nieprzezroczyste powierzchnie | 🟢 | — |
| Kafelki, ikony, kolory statusów, szybkie akcje, mało tekstu | 🟡 | Kafelków i ikon na karcie projektu, kolorów etapów, zadań i CI, zwijania długich sekcji |
| Paski postępu, schematy blokowe, widok zależności | ⚪ | Komponentów i zapisanych zależności |
| Hybryda wyglądu, gęstości, podświetlenia, pasek zasobów, profile | ❔ | Kierunek przyjęty 2027-01-02, szczegóły otwarte: [runda 2](../ankiety/decyzje/runda-2.md) |

## Znane usterki

Usterki 1–4 naprawił CP-01. Wzorzec `sk-` z usterki 5 zawęża CP-01.1 (R3), które czeka na recenzję; tekst typu „hasło: …” zapisany przed 2026-12-31 nadal wstrzymuje kopie.

1. Pakiet kontekstu zawsze podaje „Brak połączenia z GitHub API”, także gdy dane pochodzą z GitHuba (`domain/pakietKontekstu.ts`). Agent dostaje fałszywą informację.
2. Nieudana synchronizacja GitHub nie trafia do „Wymaga uwagi” (`domain/stanProjektu.ts`).
3. Niespójny kolor „Zablokowany” i domyślny priorytet.
4. `npm audit`: 15 zgłoszeń (2 krytyczne: `vite` 8.3.3 i `cross-spawn`). Luka `vite` dotyczy serwera wystawionego do sieci, a luki `react-router` renderowania po stronie serwera; aplikacja działa na `127.0.0.1` i nie używa SSR. Poprawki są w zgodnych wersjach.
5. Tekst podobny do sekretu wstrzymuje kopie. Nowy jest zatrzymywany przed zapisem, ale rekordu zapisanego wcześniej nie da się poprawić. Wzorzec `sk-` łapie też zwykłe nazwy, np. `task-management-platform`.

## Scenariusz „jeden przycisk”

| Krok | Dziś | Etap planu |
| --- | --- | --- |
| 1–2. Analiza repozytorium i braków | Raport, odczyt Git, kopiowane polecenie | CP-05 |
| 3–4. Plan i podział na etapy | Typy i reguły bez zapisu | CP-03, CP-04 |
| 5. Dobór agentów i modeli | Brak | CP-05 ręcznie, CP-09 automatycznie |
| 6. Zatwierdzenie planu | Skrót SHA-256 planu bez ekranu | CP-04 |
| 7–8. Realizacja i testy | Poza aplikacją: agent, `zadania/`, CI | CP-08 |
| 9. Naprawy w granicach | Brak | CP-09 |
| 10–12. Recenzja, scalanie, dokumentacja | Poza aplikacją, według zasad agentów | CP-08, CP-09 |
| 13. Następny etap | Brak | CP-09 |

## Plan etapów

| Etap | Wynik | Ryzyko | Zależy od |
| --- | --- | --- | --- |
| CP-01 ✅ | Naprawione usterki 1–4, przywracanie z archiwum; `npm audit` bez zgłoszeń | R2 | — |
| CP-02 | Karta projektu w kafelkach, ikony, jednolite kolory, pasek postępu z ukończonych zadań | R2 | wybrana makieta (kroki poniżej) |
| CP-03 | Zapis planów, zależności, kryteriów, zgód i przebiegów (IndexedDB v9, kopia v6) | R3 | kierunek przyjęty 2026-12-31; zlecenie etapu |
| CP-04 | Ekran planu: schemat blokowy etapów, bramki, zatwierdzanie | R2 | CP-02, CP-03 |
| CP-05 | „Kopiuj instrukcję etapu” dla Claude lub Codexa i wczytanie wyniku; pełny obieg z ręcznym uruchomieniem | R2 | CP-04 |
| CP-06 ✅ | Widok aktywnych zadań agentów z `zadania/`: wykonawca, testy, blokady, decyzje, PR | R2 | — |
| CP-07 | Prywatne repozytoria oraz szczegóły PR i Actions przez Hub | R3 | przyjęto zalogowane `gh`; zlecenie etapu |
| CP-08 | Hub uruchamia jeden zatwierdzony etap w osobnym worktree, z limitem czasu, dziennikiem i przyciskiem stop | R3 | CP-05, CP-07 |
| CP-09 | Naprawy z limitem prób, recenzja drugim modelem, scalanie, następny etap, koszty i zastępstwa | R3 | CP-08 |
| CP-10 | Interaktywna mapa gałęzi i commitów | R2 | — |
| CP-11 | center.komodrop.pl: serwer danych, logowanie, synchronizacja | R3 | decyzja o hostingu po CP-05, CP-03 |
| CP-12 | Kontrakty z Ogarniaczem, Osobistym Copilotem i Razerem | R2 | CP-05 |

```mermaid
flowchart LR
  CP02[CP-02 wygląd] --> CP04[CP-04 plan i bramki]
  CP03[CP-03 zapis planów] --> CP04
  CP04 --> CP05[CP-05 obieg ręczny]
  CP05 --> CP08[CP-08 jeden etap przez agenta]
  CP07[CP-07 prywatny GitHub] --> CP08
  CP08 --> CP09[CP-09 pełna orkiestracja]
  CP03 --> CP11[CP-11 serwer]
  CP05 --> CP12[CP-12 integracje]
  CP01[CP-01 usterki]
  CP06[CP-06 zadania agentów]
  CP10[CP-10 mapa commitów]
```

### Projekt wyglądu przed CP-02

Kierunek i otwarte pytania są w [rundzie 2](../ankiety/decyzje/runda-2.md). Nazwy D03–D08 z rozmów projektowych to kroki jednego etapu, nie nowa numeracja Centrum.

| Krok | Wynik | Kto zamyka |
| --- | --- | --- |
| D03 | 4 hybrydy i 2 eksperymenty na tych samych danych demo | agent |
| D04 | Wybrany kierunek | użytkownik |
| D05 | Kolory, wykończenie, gęstości, stany podświetlenia, ruch | użytkownik |
| D06 | Klikalny prototyp, kontrast i pomiar wydajności | agent, potem użytkownik |
| D07 | Wdrożenie, czyli CP-02 | zwykła procedura R2 |
| D08 | Wspólne komponenty | po Decision Flow 004 i drugim użyciu |

CP-02 obejmuje kartę projektu, kolory, gęstości i zasady ruchu. Przyjęte kierunki bez etapu (propozycje, niezlecone):

| Propozycja | Wynik | Ryzyko | Zależy od |
| --- | --- | --- | --- |
| CP-13 | Pasek zasobów i panel diagnostyczny; Hub czyta CPU, RAM, GPU i VRAM, niczego nie kończy | R2 | CP-02 |
| CP-14 | Profile, włączanie modułów i ich wygaszanie | R3, jeśli zapis trafi do IndexedDB | CP-02, CP-03, Decision Flow 004, znaczenie „wyłączenia” |

**Równolegle od razu:** CP-02 (projekt ekranu) i CP-10, po ustaleniu rozłącznych plików w rezerwacjach. CP-03 idzie osobno, bo zajmuje schemat danych. CP-02 i CP-10 nie powinny jednocześnie zmieniać `shared/style.css`.
