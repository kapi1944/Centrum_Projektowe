# Punkt wznowienia

Jedna aktualna wersja; nadpisuje ją skill `/pakiet-kontekstu` albo koordynator etapu. Historię ma Git, a stan zadań `npm run zadania -- przeglad`.

## Data i SHA
2027-01-02. Centrum: kod bez zmian od `4d71fc3` (CP-01 i CP-06, PR 15–17); doszła dokumentacja decyzji rundy 2. [Osobisty_Copilot](https://github.com/kapi1944/Osobisty_Copilot): bez zmian od `9d24387`.

## Gdzie jesteśmy
- CP-00 (stan operacyjny) wykonany: zasady agentów i rejestr zadań, odporny launcher, automatyczne kopie, import projektów ze skanu dysku.
- Audyt wszystkich funkcji i plan CP-01–CP-12: [CP-00_AUDYT_I_PLAN](../automatyzacja/CP-00_AUDYT_I_PLAN.md).
- CP-01 wykonany: usterki z audytu, przywracanie projektu z archiwum, `npm audit` bez zgłoszeń.
- CP-01.1 (R3, węższy wzorzec `sk-` w filtrze sekretów) gotowy na gałęzi `claude/CP-01.1-wzorzec-sk`; czeka na recenzję Codexa. Do scalenia nazwy typu `task-management-platform` nadal są uznawane za możliwy sekret.
- CP-06 wykonany: ekran „Zadania agentów” (`/agenci`). Nie czyta repozytoriów z `alternates`, dowiązaniami w `.git` lub formatem `reftable`; nie rozpoznaje mapowanego dysku sieciowego.
- Reguła „Ochrona main” włączona: wymagany PR i zielone `quality`.
- Kierunek wyglądu i granice projektów zapisane w [rundzie 2](../ankiety/decyzje/runda-2.md). Raport D01–D02 i plansze A–P leżą poza repozytorium, w `Documents/ChatGPT/Centrum Projektowe`.
- Copilot: plan 00–03 wykonany; czeka na próbę na prawdziwych produktach. Własne 22 kryteria są tylko lokalnie w `dane/kryteria.local.json`.

## Zweryfikowane (z dowodem)
Odbiór operacyjny CP-00.5. Scenariusze 2–8 sprawdzono w przeglądarce na osobnej bazie (port 5183), bez danych użytkownika.

| Nr | Scenariusz | Wynik |
| --- | --- | --- |
| 1 | Uruchomienie aplikacji launcherem | PASS (prawdziwy skrót z pulpitu, `main`, port 5173) |
| 2 | Import projektu (Ogarniacz) ze skanu dysku | PASS |
| 3 | Otwarcie karty projektu | PASS |
| 4 | Odczyt stanu Git | PASS |
| 5 | Utworzenie i zakończenie zadania | PASS |
| 6 | Zachowanie danych po ponownym otwarciu | PASS |
| 7 | Kopia automatyczna i ręczna | PASS |
| 8 | Odtworzenie po usunięciu testowej bazy oraz z pliku | PASS |

Baza użytkownika na porcie 5173 jest jeszcze pusta, więc pierwsza prawdziwa kopia powstanie po dodaniu projektu.

CP-01 i CP-06 sprawdzono w przeglądarce na osobnej bazie (port 5183): archiwizacja i przywrócenie, kolor „Zablokowany”, ekran zadań z prawdziwego rejestru.

Testy automatyczne: Hub 43, web 376, lint, typy i build.

## Niezweryfikowane
- Start po rzeczywistym restarcie komputera (sprawdzony tylko start od zera).
- Copilot: edycja, usuwanie i przywracanie z pliku w przeglądarce.

## Decyzje użytkownika
- 2026-12-18, ankieta [runda 1](../ankiety/decyzje/runda-1.md): najpierw dopracować Centrum; stack Copilota React + Vite + TS + Node + SQLite; usunąć scalone gałęzie.
- 2026-12-28: stała zgoda na PR i scalanie po zielonych kontrolach. 2026-12-31: rozszerzona o sprzątanie; R3, migracje i usuwanie danych nadal wymagają osobnej zgody.
- 2026-12-29: model oceny Copilota i reguły bramek P5 przyjęte. Nie obejmuje to zapisu danych ani ekranu bramek.
- 2026-12-31: zasady współpracy agentów 1–6 z rozszerzeniami przyjęte; cel: stan operacyjny, potem docelowo funkcjonalny.
- 2026-12-31, decyzje 1A–5A: reguła `main` bez dodatkowej akceptacji; plany w rozszerzonej IndexedDB (v9, stare dane zostają); zawężony wzorzec `sk-`; prywatny GitHub przez zalogowane `gh`, bez tokenu w aplikacji; center.komodrop.pl po CP-05. Zlecone były tylko CP-01 i CP-06.
- 2027-01-02, [runda 2](../ankiety/decyzje/runda-2.md): hybryda wyglądu M+E+N+P+I bez hologramów, ciepła zieleń i pomarańcz, trzy gęstości; Centrum jako narzędzie wewnętrzne, audio i Academy poza nim. Decision Flow 004 D: moduły działają samodzielnie i mogą być osadzane w innych aplikacjach. Nic z tego nie jest zleceniem wdrożenia.

## Otwarte decyzje
- **Decision Flow 005:** co robi wyłączenie modułu. Pytania zadawać po jednym, z wariantami ABCD i wizualizacją; kolejka jest w rundzie 2.
- Zlecenie kolejnych etapów. CP-03 i CP-07 mają ryzyko R3.
- Dawny tekst typu „hasło: …” nadal wstrzymuje kopie do czasu jego zmiany; decyzja 3A objęła tylko wzorzec `sk-`.
- Hosting center.komodrop.pl (CP-11), po CP-05.
- Stare scalone gałęzie usuwa użytkownik; strażnik blokuje agenta.

## Następny krok (propozycja)
Odpowiedź na Decision Flow 005, potem pozostałe pytania przed makietami (liczba makiet) i runda makiet do CP-02. Niezależnie: recenzja CP-01.1 (Codex, a przy wyczerpanym limicie użytkownik) i CP-10 (mapa commitów); potem CP-03.
