# ADR 0008 — Lokalny odczyt repozytoriów git przez Hub

## Kontekst

Przeglądarka nie uruchomi `git` i nie odczyta folderu z dysku poza wskazaniem przez użytkownika. Projekt wymaga sprawdzenia, czy lokalna kopia repozytorium jest czysta, na której gałęzi stoi, i jak wygląda względem origin. [ADR 0001](0001-local-first-and-hub.md) przewiduje Hub jako lokalny punkt dostępu, ale dotychczasowy Hub nie łączył się z web.

## Decyzja

Hub udostępnia jeden endpoint tylko do odczytu: `POST /repozytorium/status` z JSON `{ "sciezka": "<bezwzględna ścieżka>" }`. Odczyt wykonuje wyłącznie `git rev-parse`, `git status --porcelain=v2 --branch` i `git remote get-url origin`, z `GIT_OPTIONAL_LOCKS=0`, bez powłoki i bez `fetch`, `pull`, `checkout` ani zapisu.

Zasady:

- Dozwolone origin: `http://127.0.0.1:5173` i `http://localhost:5173`. Inne origin dostają 403, a żądania bez JSON 415. Odpowiedź nie zawiera nazw plików ani treści zmian, tylko liczby.
- Adres origin jest zwracany bez danych logowania.
- Czytane repozytorium nie może uruchamiać programów: `core.fsmonitor` i hooki są wyłączone, filtry zdefiniowane lokalnie w repozytorium są zerowane, a `status` nie wchodzi w zmiany robocze submodułów (`--ignore-submodules=dirty`). Globalne filtry użytkownika (np. Git LFS) działają. Skutek uboczny: pliki obsługiwane przez filtr zainstalowany tylko lokalnie mogą być liczone jako zmienione.
- Wynik nie jest zapisywany w IndexedDB ani w kopii zapasowej. Nie tworzy dowodu, obserwacji ani zmiany stanu `POTWIERDZONE_LOKALNIE`; decyzje o potwierdzeniu pozostają po stronie użytkownika.
- Porównanie z origin używa referencji już obecnych w repozytorium. Hub nie pobiera danych z sieci; aktualność zależy od wcześniejszego `git fetch` użytkownika.
- Hub wiąże się z `127.0.0.1`. Brak Huba nie blokuje aplikacji; UI pokazuje komunikat.

## Konsekwencje

Launcher uruchamia Hub na porcie 3001 obok serwera aplikacji. Hub nie zmienia danych, nie synchronizuje z GitHub i nie przyjmuje tokenów. Wybór folderu i jego zapisanie dalej należą do metadanych repozytorium (`sciezkaLokalna`).

## Alternatywy odrzucone

- File System Access API w przeglądarce: brak `git`, zgoda przy każdym starcie, działa tylko w Chrome/Edge.
- Uruchamianie `git` z przeglądarki lub przez `fetch` do dowolnej ścieżki: brak walidacji i zbyt szeroki dostęp.
- Zapis wyniku jako obserwacji: wymagałby zmiany magazynów IndexedDB i formatu kopii; poza zakresem.
