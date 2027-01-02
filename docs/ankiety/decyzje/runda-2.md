# Decyzje użytkownika — runda 2 (2027-01-02)

Źródło: transfer ustaleń z rozmowy w ChatGPT, przekazany przez użytkownika 2027-01-02, porównany z dokumentacją i kodem na `4d71fc3`. Numery D, P i S pochodzą z transferu. To zapis decyzji, nie polecenie wdrożenia; każdy etap wymaga osobnego zlecenia. Wcześniejsze decyzje ([runda 1](runda-1.md), 1A–5A w [PUNKCIE WZNOWIENIA](../../agents/PUNKT_WZNOWIENIA.md)) obowiązują bez zmian.

Repozytorium jest publiczne. Szczegóły planów marki i produktów audio są poza nim; tu zostają tylko granice ważne dla Centrum.

## Decyzje dotyczące Centrum

| Nr | Decyzja | Stan w aplikacji | Etap |
| --- | --- | --- | --- |
| D1 | Wygląd: hybryda koncepcji M + E + N + P + I | Obecny wygląd jest punktem wyjścia N | CP-02 |
| D2, D12 | Studyjny, futurystyczny, premium; podświetlenia i kolorowe pady jak w kontrolerach DJ | Brak | CP-02 |
| D3 | Układ zależny od wykonywanej pracy | Brak | CP-02 (zasada), rozwój bez etapu |
| D4 | Ciemna baza, ciepła i mniej nasycona zieleń, pomarańczowe podświetlenia, akcenty projektów | Zieleń jest od 2026-12-14 (`7678e6a`); główny przycisk jest żółto-bursztynowy | CP-02 |
| D5 | Animacje mówią o stanie pracy i dostosowują się do obciążenia komputera | Przejścia 140 ms, `prefers-reduced-motion` | CP-02 (zasady); pomiar obciążenia bez etapu |
| D6 | Trzy gęstości: kompaktowa, standardowa, skupienie | Brak | CP-02 |
| D7 | Skrócony pasek zasobów i rozbudowany panel diagnostyczny | Brak; Hub nie odczytuje CPU, RAM ani GPU | bez etapu |
| D8 | Kanały robocze agentów i mapa zależności | Lista zadań (`/agenci`) ma pole `zaleznosci`; brak stanu na żywo i subagentów | widok: CP-04, stan na żywo: CP-08 |
| D9 | Profile, moduły i Razer Stream Controller | Brak; w Control Hub jest akcja otwierająca Centrum | Razer: CP-12, reszta bez etapu |
| D10 | Kolejna runda makiet: 4 hybrydy i 2 eksperymenty | — | przed CP-02 |
| D11 | Wyłączony moduł gasi podświetlenie wszystkich swoich elementów | Brak włączania modułów | bez etapu; znaczenie: S6 |
| D13 | Bez hologramów; mierniki na zwykłych ekranach | — | CP-02 |
| D16 | Pytania decyzyjne w czacie: jedno naraz, warianty ABCD z wizualizacją, możliwość cofnięcia, od ogółu do szczegółu | Sposób pracy, nie funkcja aplikacji | — |

D15 (zbieranie ustaleń zamiast promptów wdrożeniowych, gdy limit Codexa jest wyczerpany) obowiązuje. Prompty D03 i D03.1 są materiałem roboczym.

## Granice projektów

| Nr | Decyzja | Znaczenie dla Centrum |
| --- | --- | --- |
| D14 | Wyraźne granice między Centrum, Academy i narzędziami audio | Procesory, racki i mierniki audio nie są funkcjami Centrum. Centrum może prowadzić te projekty tak jak każdy inny |
| D17, D20 (Decision Flow 001 D, 003 D) | Grupa hybrydowa, technologiczno-kreatywna; struktura skalowalna | Rejestr projektów nie zakłada zamkniętej listy marek |
| D18 | Centrum jest narzędziem wewnętrznym, nie marką nadrzędną | Nie pojawia się wśród marek. [Księga marki](https://github.com/kapi1944/KOMODROP) ma sześć projektów: Studio, Store, Academy, Films, Code, Webs |
| D19 (Decision Flow 002 B) | KOMODROP GROUP, nazwa preferowana, otwarta na alternatywy | Brak wpływu. Księga używa dziś „Grupa Komodrop” |
| D21 | Narzędzia projektowane osobno dla każdego projektu, jako moduły do podłączania i wyłączania | Sposób łączenia określa Decision Flow 004 |
| Decision Flow 004 D (2027-01-02) | Moduł działa samodzielnie i może być osadzony w innej aplikacji | Centrum pozostaje osobnym narzędziem wewnętrznym; z innymi aplikacjami łączy je kontrakt danych ([ADR 0006](../../adr/0006-integration-sdk.md)) |
| D22 | Powiązane produkty audio to osobny projekt | Poza zakresem |

Do Decision Flow 004 agent zarekomendował ograniczenie: moduł przygotowuje się do osadzania dopiero, gdy potrzebują go dwa projekty, a launcher może powstać później. Użytkownik wybrał wariant D bez odniesienia się do tego ograniczenia, więc jest to zasada robocza, nie decyzja. Sposób techniczny osadzania (pakiet, osobne okno, ramka) pozostaje otwarty i wymaga ADR przed pierwszym użyciem.

## Odnalezione materiały

Raport D01–D02 (8 stron), cztery plansze A–P i prompty są na komputerze użytkownika w `Documents/ChatGPT/Centrum Projektowe`. Nadal brakuje grafik H01–H04 i X01–X04 oraz treści wariantów Decision Flow 001–004. Próbka zieleni ma znak wodny banku zdjęć, więc jest tylko wzorcem i nie trafia do repozytorium.

Co plansze wnoszą do hybrydy D1:

| Koncepcja (ocena /140) | Co przejąć | Ograniczenie z raportu lub planszy |
| --- | --- | --- |
| M Studio Grade (119) | Osobny kanał projektu z segmentowym miernikiem, wspólna sekcja wybranego projektu | Długie nazwy wymagają szerokiego okna |
| E Project Nexus (121) | Matryca projekt × blokady, decyzje, agenci, testy | Puste pola zajmują miejsce; chłodny turkus planszy jest sprzeczny z D4 |
| N Emerald Evolution (118) | Obecna nawigacja, pas „Wymaga uwagi”, następny krok | Krótsze karty chowają szczegóły etapu |
| P Experimental Original (121) | Podział „Mój ruch / W toku / Plan / Poza kolejką” | Błędne przypisanie ukryje sprawę; jasne tło planszy jest sprzeczne z D4 |
| I KOMODROP DNA (121) | Lista z inspektorem wybranego projektu | Na wąskim ekranie inspektor zabiera miejsce nazwom |

Plansze pokazują fikcyjny procent całego projektu. Centrum nie ma definicji takiego postępu; CP-02 przewiduje pasek z ukończonych zadań.

### Wzorzec zieleni

Zaakceptowana jest czwarta kolumna próbki, trzecia i piąta są odrzucone. Pomiar z pliku JPEG (wartości przybliżone):

| Kolumna | Barwa bazowa | Odcień / nasycenie / jasność |
| --- | --- | --- |
| 3, odrzucona | `#335926` | 105° / 40% / 25% |
| 4, zaakceptowana | `#223F18` | 105° / 45% / 17% |
| 5, odrzucona | `#03A53C` | 141° / 96% / 33% |

Kolumny 3 i 4 mają ten sam odcień, więc decyduje ciemniejsza baza, a od kolumny 5 odróżnia je odcień i nasycenie. Obecne tła Centrum (104–108°, nasycenie ok. 29%) już pasują do wzorca.

## Oczekujące na decyzję

Kolejność według tego, co blokuje najwięcej.

| Nr | Pytanie | Blokuje | Rekomendacja |
| --- | --- | --- | --- |
| **S6** | **Następne pytanie, Decision Flow 005:** co robi wyłączenie modułu: gasi światło, wstrzymuje odświeżanie, zatrzymuje proces czy zwalnia zasoby | D11, P5, CP-14 | Dwie osobne akcje: „Wygaś” i „Wyłącz”; samo wygaszenie nigdy nie zatrzymuje pracy agenta |
| P2, S1 | Liczba makiet: 4+2 czy 4+4 | rundę makiet | 4+2 (D10); późniejsze 4+4 padło przy narzędziach audio |
| P1 | Ostateczna koncepcja | CP-02 | Wybrać po makietach. Transfer wskazuje H04 + X01 + X04 bez hologramów |
| P3 | Dokładne kolory | CP-02 | Paletę transferu użyć w makietach, po poprawkach kontrastu poniżej |
| P4 | Wykończenie: mat, satyna, metal | CP-02 | Satyna, metal tylko w akcentach |
| P5 | Poziomy podświetlenia 100/75/40/15/0% | stany komponentów | Oddzielić jasność od stanu pracy; ostrzeżenia nigdy nie gasną |
| P6 | Progi oszczędzania zasobów | D5, D7 | Nie tylko RAM; nigdy nie kończyć obcych procesów |
| P7 | Wspólne biblioteki ekosystemu | podział pakietów | Osobne biblioteki zamiast jednej wspólnej aplikacji; współdzielić dopiero to, czego używają dwa projekty |
| P8 | Modułowa telemetria Centrum | — | Odłożyć: najpierw panel z D7 i mapa z D8 |
| P9 | Funkcje Razer Stream Controller | CP-12 | Specyfikacja po CP-05 |
| P10 | Podział makiet między subagentów A–F | rundę makiet | Uprościć: audyt już jest w raporcie D01; zasady agentów 1–6 bez zmian |
| S7 | Nazwy robocze (CORE, PROBE, AIS, Live Circuit, RACK, Digital Twin, skróty) | — | Nie używać w kodzie ani interfejsie do zatwierdzenia |
| 5.6 | Język interfejsu i nazwy modułów | — | Zostaje polski |

P12 (Osobisty Copilot): bez nowych ustaleń. Obowiązują osobne repozytorium i dane oraz kontrakt dopiero w CP-12.

### Kontrast proponowanej palety

Policzony według WCAG 2 wobec tła `#101210`; drobny tekst wymaga 4,5 : 1, kontrolki i ikony 3 : 1.

| Kolor | Na `#101210` | Na panelu `#252925` | Wniosek |
| --- | --- | --- | --- |
| `#80A85B` | 6,87 | 5,39 | Tekst i ikony |
| `#56843D` | 4,27 | 3,35 | Ikony i mierniki, nie drobny tekst |
| `#37652B` | 2,74 | 2,15 | Tylko powierzchnie |
| `#E49B39` | 8,11 | 6,36 | Główny akcent |
| `#C47B27` | 5,56 | 4,37 | Na panelu tylko ikony |
| `#777E74` | 4,50 | 3,53 | Za słaby na tekst drugorzędny w panelu |
| `#D9DDD5` | 13,67 | 10,72 | Tekst podstawowy |

Największa zmiana względem obecnej aplikacji to akcent: dziś 39–41° (żółty bursztyn), w propozycji 29–36° (pomarańcz).

## Sprzeczności z transferu i z porównania

| Nr | Rozstrzygnięcie |
| --- | --- |
| S1 | Obowiązuje 4+2, dopóki użytkownik nie zdecyduje inaczej |
| S2 | Kierunek rozstrzygnięty (D4), wartości otwarte (P3) |
| S3 | Futurystycznie, bez hologramów (D13) |
| S4, S5 | Rozstrzygnięte w „Granicach projektów” |
| S8 | Podział A–F dotyczy tylko makiet; zasady agentów 1–6 bez zmian |
| S9 | Zatwierdzenie wyglądu nie zmienia reguły `main` (PR i zielone `quality`) |
| S10 | Potwierdzone: nic w transferze nie zmienia decyzji 1A–5A |
| S11 | D03–D08 to kroki projektowania wewnątrz CP-02, nie osobne etapy; patrz [plan](../../automatyzacja/CP-00_AUDYT_I_PLAN.md) |
| S12 | Sprawdzone: na `main` nie ma wdrożenia tych promptów |
| S13 | Częściowo usunięte: raport i plansze A–P odnalezione |
| nowe | Raport ma tryby ruchu ECO, BALANCED, DYNAMIC i PRESENTATION, a P6 tryby Premium, Balanced, Eco i Critical. Do ujednolicenia przy P6 |
| nowe | Nazwa „Project Observatory” oznacza K z planszy 03 i X02 z nowej rundy. X02 wymaga innej nazwy |
| nowe | Pomarańcz ma być podświetleniem (D4), a dziś oznacza ostrzeżenie (`#E8903A`) i jest bliski głównemu przyciskowi. Przy P3 trzeba rozdzielić akcent od ostrzeżenia, np. ikoną i kształtem, nie tylko odcieniem |
| nowe | D7 wymaga odczytu zasobów przez Hub, bo przeglądarka ich nie udostępnia. To nowa funkcja, nie tylko wygląd |
| nowe | D9 wymaga miejsca na profile. Zapis w IndexedDB to zmiana schematu (R3) i kolizja z CP-03 |

## Punkt kontynuacji

Ostatnia decyzja: Decision Flow 004, wariant D (samodzielnie i w środku). Oryginalne warianty tego pytania nie zachowały się, więc użytkownik wybierał ze sformułowanych na nowo. Następne pytanie: **Decision Flow 005, znaczenie wyłączenia modułu (S6)**.
