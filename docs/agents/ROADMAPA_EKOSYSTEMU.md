# Roadmapa ekosystemu: Centrum Projektowe + Osobisty Copilot + agenci

> Historyczna. Aktualny stan funkcji i kolejność etapów Centrum: [CP-00_AUDYT_I_PLAN](../automatyzacja/CP-00_AUDYT_I_PLAN.md).

Stan: 2026-11-21, aktualizacja 2026-12-11 (P3 i rdzeń P5 na `main`, HEAD `8a5a57b`). Legenda: ✅ zaimplementowane i sprawdzone · 🔵 w trakcie · 🟠 wymaga decyzji · 🔴 blokada · ⚪ zaplanowane/niezweryfikowane. Źródło założeń: Master Context 2026-11-21 (dokument wejściowy, nie jest w repo); stan faktyczny zweryfikowano w Git i kodzie.

## Stan rzeczywisty (zweryfikowany 2026-11-21)

| Obszar | Fakt | Dowód |
| --- | --- | --- |
| UX/A0 | ✅ **Już na `main`** (PR #1, commit scalający `b9e4e24`, 20:17 +0100). Master Context twierdził, że tylko na gałęzi — to nieaktualne. Drzewo `codex/ux-rescue-01` = drzewo `origin/main` (`git diff` puste) | `git log origin/main`, `git diff HEAD origin/main` |
| Jakość Centrum | ✅ lint, typecheck, test (web 298, hub), build — wszystkie exit 0 na `6a1798a` (drzewo identyczne z `main`) | przebieg lokalny 2026-11-21 |
| Skille Codex (4) | ✅ na `main`; nie zmieniane | `.agents/skills/` |
| Agenci/skille Claude Code | ✅ **Już na `origin/main`** (`3ddf067`, utwardzenie strażnika `c48e720`, zweryfikowane `git ls-remote` 2026-11-28); ładowanie i zachowanie agentów sprawdzone w żywej sesji (E4–E4e), headless (E5) i menu `/` (E6) niesprawdzone | [ARCHITEKTURA](ARCHITEKTURA_AGENTOW.md), [EWALUACJE](EWALUACJE.md) |
| Wykonawca agentowy w aplikacji | ⚪ nie istnieje (Hub = health-check) | README, kod `apps/hub` |
| Osobisty Copilot | 🟠 lokalny `main` = zdalny `main` = `0cd656e`, czysto; **same dokumenty i prompty, zero kodu** | `git status`, brak `package.json`/`src` |
| Kryteria mentora (22) | 🟠 brak źródła w repo; `MODEL_DANYCH.md` ma 6 kryteriów rankingowych | wymaga oryginalnych wiadomości / archiwum ZIP |

## Mapa i kolejność

```mermaid
flowchart TD
    M0[✅ M0 UX/A0 na main] --> P2[✅ P2 agenci i skille Claude Code<br/>na main; E5/E6 do wykonania]
    P2 --> P3[✅ P3 Centrum: 'Sprawdź stan projektu' I1<br/>na main (PR 2): karta projektu, raport + polecenie /audyt-repo]
    P2 --> C0[🟠 C0 Copilot: decyzja o stacku i odzyskanie kryteriów mentora]
    C0 --> C1[⚪ C1 katalog produktów + zapis + eksport/backup]
    C1 --> C2[⚪ C2 ocena 6 kryteriów + ręczny TOP 10]
    C2 --> C3[⚪ C3 raport 10 URL AliExpress + szkic wiadomości]
    P3 --> P5[🔵 P5 Centrum: plan jako dane, Stage Gates<br/>rdzeń logiki na main (PR 3); zapis, UI, A1, A3 później]
    P5 --> P7[⚪ P7 pojedynczy etap przez agent host A3,A5,A6,A8]
    C3 --> P6[⚪ P6 Copilot: źródła rynku, studio scenariuszy C4–C8]
    P5 --> P8[⚪ P8 kontrakt Centrum↔Copilot↔Ogarniacz]
    P6 --> P8
```

Zależności kluczowe: C0→C3 **nie czeka** na P5–P7 (MVP Copilota nie zależy od orkiestracji Centrum). P3 nie wymaga A4–A8, bo nie ma efektów ubocznych.

## Zestawienie etapów

| ID | Cel | Najmniejsze użyteczne wdrożenie | Kryterium odbioru | Decyzja człowieka |
| --- | --- | --- | --- | --- |
| P2 | własny system agentów | 5 agentów, 6 skilli, strażnik, testy | ✅ na `main`; strażnik, testy i E4–E4e ✅; E5 (headless) i E6 (menu `/`) do wykonania | uruchomienie E5–E6 |
| P3 / I1 | jeden przycisk „Sprawdź stan projektu” | ✅ na `main` (PR 2, `ee67f1e`): sekcja na karcie projektu: raport z danych lokalnych (wiek obserwacji, braki), opcjonalne „Odśwież z GitHub” po kliknięciu, kopiowane polecenie `/audyt-repo` | brak zapisu domeny, oznaczenie wieku danych, testy domeny i UI | ✅ rozstrzygnięte 2026-11-29: karta projektu, raport + prompt, dane lokalne + odświeżenie GitHub |
| C0 | Copilot: fundament | audyt lokalny=zdalny ✅; **wybór stacku**; odzyskanie 22 kryteriów | zapisana decyzja (ADR lub dokument) | 🟠 stack i źródło kryteriów |
| C1–C3 | Copilot: zadanie mentora | 50 produktów → TOP 10 → raport 10 URL | `AKCEPTACJA.md` + E2E (restart, duplikaty, dokładnie 10, polskie znaki, backup) | zatwierdzenie TOP 10 zawsze ręczne |
| P5 | Stage Gates | 🔵 rdzeń A4 na `main` (PR 3, `8a5a57b`, 2026-12-10; reguły przyjęte przez użytkownika 2026-12-29): model planu, walidator, 4 bramki (Zakres, Jakość, Odbiór, Publikacja), dowody ręczne; bez zapisu i UI — [STAGE_GATES](../v2/STAGE_GATES.md) | stary SHA/cancelled/brak dowodu ≠ PASS (testy) | ✅ rozstrzygnięte 2026-11-29: tylko użytkownik zatwierdza; zapis i UI osobno |
| P7 | wykonanie etapu z aplikacji | A3,A5,A6,A8 po porównaniu SDK/MCP | audyt → plan → zgoda → patch → CI → odbiór | zakres autonomii (domyślnie odczyt + zatwierdzone pliki) |
| P6, P8 | rynek/studio; integracje | po MVP | wg `AKCEPTACJA.md` Copilota | źródła i konta autoryzowane |

## Szybsza ścieżka wartości (zamiast sekwencji A1–A9)

1. **Teraz:** workflow ręczny przez skille (✅) — daje 80% scenariusza „jednym poleceniem”, bez ryzyka efektów ubocznych w aplikacji.
2. **I1:** przycisk tylko do odczytu (raport + polecenie).
3. Dopiero potem Stage Gates, a na końcu wykonawca. Każdy kolejny poziom wymaga dowodu poprzedniego.

## Copilot — porównanie stacków do decyzji C0 (propozycja, nie wybór)

| Wariant | Plusy | Minusy |
| --- | --- | --- |
| A. React+Vite+TS (jak Centrum) + lokalny Node + SQLite | wspólna wiedza i komponenty, plik bazy łatwy do backupu i skryptów agentów, praca bez przeglądarkowego originu | trzeba mały backend; sprawdzić dojrzałość `node:sqlite` w Node 24 lub użyć utrzymywanego sterownika |
| B. Next.js full-stack + SQLite | jeden projekt, SSR/API w pakiecie | cięższy framework, mniej zbieżny z Centrum |
| C. Streamlit | najszybszy prototyp tabel/wykresów | słabszy UX i testy E2E, inny język, trudniejsze Domain Packs |

Wstępna rekomendacja do weryfikacji: **A** (zgodność z ekosystemem, trwały plik SQLite poza originem przeglądarki, łatwy eksport CSV z BOM). Nie wprowadzać żadnego stacku przed decyzją.

## Skill-e domenowe Copilota — kiedy

Dopiero z modułem, który obsługują (`/ocen-produkt` z C2, `/raport-mentora` z C3, dalsze po MVP). Nie tworzymy ich wcześniej.

## Lista decyzji dla człowieka

1. ✅ Agenci i skille są na `origin/main` (zweryfikowane 2026-11-28); gałąź `claude/agenci-i-skille-01` nie istnieje zdalnie i nie jest potrzebna.
2. ✅ C0 (2026-12-18, [ankieta r1](../ankiety/decyzje/runda-1.md)): stack Copilota = wariant A (React + Vite + TS + lokalny Node + SQLite); oryginał kryteriów mentora dostarczony przez użytkownika (dokument poza repozytorium). Kodu Copilota nadal nie ma; start po ręcznym odbiorze Centrum.
3. ✅ P3: miejsce w UI = karta projektu (decyzja 2026-11-29).
4. 🟠 Router modeli i nakładu, równoległe zadania, weryfikacja krzyżowa modeli i silnik decyzji „Jev” — odłożone na później; nie zaplanowane jako etap, nic nie zaimplementowano.
5. 🟠 Usunięcie scalonych gałęzi (lokalne `claude/agenci-i-skille-01`, `claude/p3-sprawdz-stan-01`, `codex/ux-rescue-01`; zdalne `claude/p3-sprawdz-stan-01`, `codex/ux-rescue-01`, `feat/uruchamianie-jednym-kliknieciem`): decyzja „usunąć wszystkie” zapisana 2026-12-18, wykonanie czeka na potwierdzenie.
