# Punkt wznowienia

Jedna aktualna wersja; nadpisuje ją skill `/pakiet-kontekstu` albo koordynator etapu. Historię ma Git, a stan zadań `npm run zadania -- przeglad`.

## Data i SHA
2026-12-31. Centrum: `main` po scaleniu CP-00.1, CP-00.2 i CP-00.3 (`c5eca58`). [Osobisty_Copilot](https://github.com/kapi1944/Osobisty_Copilot): bez zmian od `9d24387`.

## Gdzie jesteśmy
- CP-00 (stan operacyjny) wykonany: zasady agentów i rejestr zadań, odporny launcher, automatyczne kopie, import projektów ze skanu dysku.
- Audyt wszystkich funkcji i plan CP-01–CP-12: [CP-00_AUDYT_I_PLAN](../automatyzacja/CP-00_AUDYT_I_PLAN.md). Kolejne etapy nie są jeszcze zlecone.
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

Testy automatyczne: Hub 26, web 360, lint, typy i build.

## Niezweryfikowane
- Start po rzeczywistym restarcie komputera (sprawdzony tylko start od zera).
- Copilot: edycja, usuwanie i przywracanie z pliku w przeglądarce.

## Decyzje użytkownika
- 2026-12-18, ankieta [runda 1](../ankiety/decyzje/runda-1.md): najpierw dopracować Centrum; stack Copilota React + Vite + TS + Node + SQLite; usunąć scalone gałęzie.
- 2026-12-28: stała zgoda na PR i scalanie po zielonych kontrolach. 2026-12-31: rozszerzona o sprzątanie; R3, migracje i usuwanie danych nadal wymagają osobnej zgody.
- 2026-12-29: model oceny Copilota i reguły bramek P5 przyjęte. Nie obejmuje to zapisu danych ani ekranu bramek.
- 2026-12-31: zasady współpracy agentów 1–6 z rozszerzeniami przyjęte; cel: stan operacyjny, potem docelowo funkcjonalny.

## Otwarte decyzje
- Reguła `main` na GitHubie (propozycja w [WSPOLPRACA_AGENTOW](WSPOLPRACA_AGENTOW.md)).
- Migracja IndexedDB v9 dla planów, zgód i przebiegów (CP-03).
- Czy kopia lokalna może zawierać tekst wyglądający jak sekret. Dziś taki rekord wstrzymuje kopie do czasu jego zmiany.
- Logowanie do GitHuba w Hubie (CP-07) i hosting center.komodrop.pl (CP-11).
- Stare scalone gałęzie usuwa użytkownik; strażnik blokuje agenta.

## Następny krok (propozycja)
CP-01 (usterki), CP-06 (widok zadań agentów) i projekt ekranu CP-02; CP-03 po zgodzie na migrację.
