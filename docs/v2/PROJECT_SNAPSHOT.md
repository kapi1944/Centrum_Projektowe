# Etap 8 — aktualny stan i uwaga

`MigawkaProjektu` (`ProjectSnapshot`) i `ElementUwagi` (`AttentionItem`) są projekcjami istniejących danych, nie dodatkowymi encjami projektu. Polskie pola odpowiadają wymaganym polom kontraktu: `projektId`, `rewizja`, `wygenerowano`, `podsumowanie`, `aktualneCele`, `aktywneOgraniczenia`, `aktywneDecyzje`, `otwartePytania`, `blokery`, `aktualnaPraca`, `sugerowaneDzialania`, `nieaktualneElementy`; uwaga zawiera też typ, wagę, tytuł, opis, powód, odnośniki źródeł, czas utworzenia i opcjonalny czas rozwiązania.

Po zakończeniu istniejącej transakcji ChangeSet rejestr odczytuje zatwierdzone dane i DomainEvents. Lokalny projektor aktualizuje obraz zmienionych projektów. Klucz cache uwzględnia jawny zakres projektów decyzji i zdarzeń domenowych. Niezmienione projekty zachowują ten sam obiekt. Niepowodzenie zapisu nie publikuje nowego stanu. Import lub ponowne otwarcie odtwarza projekcję ze źródeł; format kopii i wersja IndexedDB pozostają bez zmian.

Projektor nie ma osobnego trwałego kursora z ADR 0003: za każdym razem wylicza wynik z kanonicznego stanu, a cache służy tylko unikaniu powtórnego obliczenia. Nie stosuje skutków zdarzeń przyrostowo, więc ponowny odczyt tego samego eventId nie powiela skutków ani uwagi. Unikalność zdarzeń i idempotencję ChangeSet zapewnia istniejąca transakcja. Po błędzie projekcji ponowny odczyt odtwarza całość bez zgubienia zdarzeń; zatwierdzona domena pozostaje zapisana. Są to równoważne gwarancje odtwarzania dla tej projekcji, bez kursora przetwarzania przyrostowego Impact Engine.

Korekta wspólnej decyzji jest widoczna we wszystkich projektach z jej jawnego zakresu. Ograniczenia, uwaga i ostatnie zmiany prowadzą do projektu, w którym zapisano źródłową korektę. Widok uwagi udostępnia filtry projektu, typu i wagi; filtrowanie nie zapisuje zmian domeny.

Rewizja jest deterministycznym, pełnym kluczem treści projekcji; nie jest licznikiem operacji. Czas wygenerowania oznacza najnowszy czas danych domenowych uwzględnionych w stanie, nie zegar odczytu. Odrzucona korekta nie zmienia migawki; jej rozstrzygnięcie może usunąć uwagę o oczekującej weryfikacji. Kolejność źródłowych tablic nie wpływa na wynik.

Cel pochodzi z aktualnego opisu projektu. Podsumowanie jest dosłownym zapisem punktu powrotu użytkownika. Nie interpretujemy automatycznie tekstu ani podsumowań dostawcy analizy. Ograniczenia pochodzą z zastosowanych korekt typu zmiana ograniczenia / ograniczenie techniczne, których wartość nadal odpowiada bieżącemu celowi korekty. Decyzje proponowane, zastąpione i odrzucone nie obowiązują. Praca zakończona lub porzucona, pytania rozstrzygnięte i nieaktywne blokery nie trafiają do aktualnego stanu.

Następny krok pochodzi z punktu powrotu; przy jego braku sugestią jest pierwsza praca do zrobienia lub w toku, według priorytetu i identyfikatora. Jest to propozycja bez zapisu i bez automatycznej zmiany planu. Brak obu źródeł tworzy uwagę. Sugestia nie gwarantuje, że aktywny bloker pozwala ją wykonać.

Reguły uwagi: aktywny bloker, proponowana decyzja, aktywna praca powiązana z zastąpioną/odrzuconą decyzją, nieprzetworzony przypisany wpis, nierozstrzygnięta korekta, oczekująca propozycja wpływu, niezastosowana preferowana analiza, nieudana synchronizacja GitHub (do następnej udanej; anulowanie się nie liczy) i brak następnego kroku. Każda zawiera „Dlaczego to widzę?” oraz odnośniki do ekranu źródłowego. Rozwiązanie przyczyny usuwa element z projekcji; historia pozostaje w istniejących źródłach. Projekty archiwalne, zakończone i porzucone nie generują uwagi.

Typy konfliktu i nieaktualnego dokumentu są częścią modelu, lecz nie generują fikcyjnych zgłoszeń: obecny system nie ma kanonicznych rekordów dokumentów. Nie dodano integracji ani AI.

Widoki: `/uwaga` — „Wymaga uwagi”; sekcja „Stan teraz” na projekcie, oddzielona od historii i formularza punktu powrotu. Ostatnie zaakceptowane zmiany wynikają z ostatnich DomainEvents i prowadzą do korekt.

## Sprawdź stan projektu (P3 / I1)

Sekcja „Sprawdź stan projektu” na karcie projektu (`/projekty/:projektId`, pod „Stan teraz”) składa raport z danych już zapisanych w aplikacji: obrazu projektu (blokery, pytania, praca, uwaga, następny krok) oraz ostatniej obserwacji każdego powiązanego repozytorium (gałąź, SHA, źródło, weryfikacja, ostatni status workflow, jeśli został pobrany). Logika jest czystą funkcją `zbudujRaportStanuProjektu` (`domain/raportStanuProjektu.ts`): bez zapisu, bez sieci, bez zmiany wersji IndexedDB i formatu kopii.

- **Wiek danych.** Obserwacja starsza niż 24 godziny albo jej brak jest oznaczona jako nieaktualna (ta sama granica co status połączenia GitHub). Braki w danych są wypisane, a nie uzupełniane domysłem.
- **Sieć tylko na żądanie.** Przycisk „Odśwież z GitHub: …” uruchamia istniejącą synchronizację (publiczny odczyt REST, wspólna instancja `infrastructure/synchronizacjaGitHubWspolna.ts`); raport nie odczytuje GitHub sam. Wynik i ewentualny błąd zapisują się tak jak przy synchronizacji na stronie repozytoriów.
- **Polecenie dla agenta.** „Kopiuj polecenie audytu” daje tekst `/audyt-repo` z nazwą projektu, nazwą i adresem repozytorium, ostatnim znanym SHA oraz czasem obserwacji. Nie zawiera notatek repozytorium ani treści wpisów. Aplikacja go nie uruchamia; wklejasz je w Claude Code.
- **Granice.** Status CI opisuje tylko dane uruchomienie workflow i nie dowodzi poprawności ani wdrożenia. Raport nie jest zatwierdzeniem zmian domenowych.
