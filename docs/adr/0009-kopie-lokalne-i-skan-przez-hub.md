# ADR 0009 — Automatyczne kopie i skan repozytoriów przez Hub

## Kontekst

Dane aplikacji są tylko w IndexedDB jednego profilu przeglądarki, pod adresem `http://127.0.0.1:5173`. Wyczyszczenie danych witryny, zmiana profilu lub awaria usuwa wszystko, czego użytkownik sam nie wyeksportował. Dodanie projektów wymaga dziś ręcznego przepisywania ścieżek i adresów. [ADR 0008](0008-lokalny-odczyt-git-przez-hub.md) zakładał Hub tylko do odczytu.

## Decyzja

Hub dostaje jedną operację zapisu: kopie eksportu aplikacji. Format kopii (v5) i IndexedDB (v8) się nie zmieniają, a źródłem prawdy pozostaje przeglądarka.

| Trasa (POST, JSON) | Działanie |
| --- | --- |
| `/kopie/zapisz` | Zapisuje eksport, jeśli dane różnią się od najnowszej kopii |
| `/kopie/lista`, `/kopie/odczyt` | Lista kopii i treść jednej kopii, wskazanej nazwą |
| `/repozytoria/skan` | Odczyt repozytoriów Git w podanych folderach i do dwóch poziomów niżej |
| `/repozytorium/zadania` | Od CP-06: rejestr zadań agentów (`zadania/*.json`) z gałęzi lokalnych i pobranych z origin, bez uruchamiania kodu repozytorium |

Kopie:

- Folder: `%USERPROFILE%\CentrumProjektowe\kopie`, poza repozytorium. Zmienia go tylko zmienna `CENTRUM_KATALOG_KOPII`; żądanie nie może podać ścieżki.
- Zapis: plik tymczasowy, `fsync`, ponowny odczyt, zmiana nazwy. Istniejąca kopia nie jest nadpisywana.
- Aplikacja wysyła kopię około 3 sekundy po uruchomieniu i po każdej zmianie. Po błędzie ponawia próbę za minutę i pokazuje ostrzeżenie na górnym pasku.
- Zostają: 20 najnowszych kopii, wszystkie z ostatnich 48 godzin (do 200 i do 500 MB), ostatnia z każdego z 30 ostatnich dni z kopiami, ostatnia z każdego miesiąca oraz 10 ostatnich sprzed nagłego zmniejszenia danych. Hub usuwa tylko pliki o własnym wzorze nazwy.
- Pusta baza nie jest zapisywana, więc nowy profil nie wypiera dobrych kopii. Gdy baza jest pusta, a kopie istnieją, aplikacja proponuje przywrócenie.
- Zanim Hub uzna, że nic się nie zmieniło, sprawdza treść najnowszego pliku, a nie tylko nazwę.
- Eksport nadal odrzuca dane wyglądające jak sekret. Jeden taki rekord wstrzymuje więc kopie, a wpisów i historii nie da się edytować. Dlatego aplikacja sprawdza tekst użytkownika przed zapisem i prosi o zmianę. Dla rekordów zapisanych wcześniej komunikat wskazuje magazyn i ID. Zmiana tej reguły wymaga decyzji użytkownika.
- Przywrócenie używa istniejącej walidacji i importu. Przed „Zastąp” aplikacja zapisuje obecne dane; bez tej kopii wymaga osobnej zgody.

Bezpieczeństwo:

- Hub słucha na `127.0.0.1`. Nowe trasy wymagają nagłówka `Origin` aplikacji pod `127.0.0.1`; `localhost:5173` jest odrzucany, bo to domyślny adres innych projektów Vite. To chroni przed innymi stronami w przeglądarce, nie przed programem działającym na koncie użytkownika, który i tak może czytać jego pliki.
- Zadania agentów są czytane same po otwarciu widoku, także z repozytorium, które ktoś mógł spreparować. Dlatego Git nie otwiera jego `.git` ani nie wczytuje jego ustawień: gałęzie czyta Hub, a Git dostaje własny pusty katalog i sam magazyn obiektów. Hub odrzuca ścieżki sieciowe, dowiązania w `.git` i obiekty pożyczone z innego repozytorium (`alternates`). Nie obsługuje formatu `reftable` i nie rozpoznaje mapowanego dysku sieciowego.
- Kopia nie jest szyfrowana i leży na tym samym dysku. Nie zastępuje kopii na innym nośniku.

Skan:

- Tylko odczyt, bez sieci i bez wchodzenia w dowiązania; Git działa z zabezpieczeniami z ADR 0008, bez sprawdzania podpisów i bez dociągania brakujących obiektów, a adresy są zwracane bez danych logowania.
- Wynik jest podglądem. Rejestr zmienia dopiero wybór użytkownika, a status projektu zawsze wybiera użytkownik.

## Alternatywy odrzucone

- Automatyczne pobieranie plików przez przeglądarkę: zaśmieca folder pobranych i nie ma porządkowania.
- File System Access API: zgoda odnawiana po restarcie przeglądarki.
- Przeniesienie bazy do Huba (SQLite): wymaga migracji danych i osobnej zgody. Pozostaje kierunkiem dla pracy na wielu urządzeniach.
