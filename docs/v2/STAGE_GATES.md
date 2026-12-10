# Bramki etapu (Stage Gates, A4) — rdzeń logiki

Stan: 2026-11-29. Moduł `apps/web/src/domain/bramkiEtapu.ts` to **czysta, deterministyczna ocena** bez zapisu, sieci, UI i wykonawcy. Nie dotyka IndexedDB, formatu kopii ani istniejących decyzji i korekt domenowych; nie nadaje statusów DONE ani nie zatwierdza zmian domenowych. Plan etapów: [A0](../automatyzacja/A0_AUDYT_I_PLAN.md), sekcja „Zatwierdzony plan i Stage Gates”.

## Co jest, a czego nie ma

| Jest | Nie ma (osobne zlecenia) |
| --- | --- |
| model planu (etapy, zależności, dozwolone pliki, kryteria, wymagane kontrole), walidator i wykrywanie cyklu | trwały zapis planu, zgód i dowodów (wymaga decyzji o IndexedDB i kopii) |
| skrót SHA-256 kanonicznej treści planu wiążący zgodę | ekran w aplikacji |
| cztery bramki: Zakres, Jakość, Odbiór, Publikacja | bramki Wykonanie i Kontynuacja (wymagają wykonawcy, A8) |
| dowody wpisywane ręcznie z SHA i czasem | automatyczny odczyt wyników CI (A3) i kontrakt raportów (A1) |

## Zasady

- **Zgodę na plan, odbiór etapu i zgodę na publikację nadaje wyłącznie użytkownik** (`zatwierdzil: 'UZYTKOWNIK'`; każda inna wartość daje FAIL). Agent ani wynik CI ich nie zastępują.
- **Zmiana treści planu, rewizji, bazy repozytorium albo SHA unieważnia zgodę.** Stary SHA, anulowane, pominięte lub bez wyniku uruchomienie i brak dowodu nie są PASS.
- Wynik: `PASS` (warunki spełnione), `FAIL` (dowód naruszenia: porażka kontroli, zmieniony plan, zgoda nie od użytkownika, niepoprawny plan), `BLOCKED` (brakuje dowodu lub zgody, albo jest nieaktualny).
- Bramki są łańcuchem: Jakość, Odbiór i Publikacja są `BLOCKED`, dopóki poprzednia bramka nie ma `PASS`.
- Dla każdej kontroli liczy się najnowszy dowód dla bieżącego SHA; dowód z nieczytelnym czasem jest pomijany. SHA porównuje się dokładnie (bez wielkości liter i spacji): dowód ze skróconym SHA nie dopasuje się do pełnego — wpisuj pełny.
- Ścieżki w `dozwolonePliki` nie mogą być absolutne, puste ani zawierać `..`.

## Bramki

| Bramka | PASS gdy |
| --- | --- |
| Zakres | plan poprawny, etap należy do planu, zgoda użytkownika dla tej rewizji i skrótu treści, baza SHA zgodna, zależne etapy ukończone |
| Jakość | każda wymagana kontrola ma najnowszy dowód `SUKCES` dla bieżącego SHA |
| Odbiór | odbiór użytkownika dla tego etapu i SHA potwierdza wszystkie kryteria odbioru |
| Publikacja | odrębna zgoda użytkownika na wskazaną operację (push, PR, merge, wdrożenie) dla bieżącego SHA; bez wskazanej operacji zawsze `BLOCKED` |

## Weryfikacja

`apps/web/src/domain/bramkiEtapu.test.ts`: 33 testy (komplet PASS, brak zgody, zmiana treści i rewizji, zgoda nie od użytkownika, baza SHA, zależności, cykl/duplikaty/ścieżki, dowody dla starego SHA, porażka/anulowanie/pominięcie/brak wyniku, kolejność dowodów w czasie, odbiór i publikacja, deterministyczny skrót, brak mutacji danych). Test kontrolny: celowe zepsucie reguły SHA lub rewizji zostało wykryte przez testy.

## Dalsze kroki (każdy osobno)

Trwały zapis (wymaga zgody na zmianę persistence), ekran planu i bramek, kontrakt raportów jakości (A1), odczyt dowodów z GitHub Actions (A3), wykonawca (A8).
