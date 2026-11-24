# Raport — Etap 03: Model danych (PostgreSQL)

Data: 2026-11-24 · Repozytorium: `dsulkowski71/taleofmusic`, gałąź `main`

## Podsumowanie

Powstał znormalizowany schemat PostgreSQL dla DJ-setów, źródeł, artystów, utworów, festiwali i ich edycji,
wydarzeń, venue, scen, aliasów i relacji — z rejestrem encji, kolejką niepewnych dopasowań i dziennikiem scaleń.
Migracje są generowane automatycznie i testowane od pustej bazy na jednorazowym PostgreSQL w GitHub Actions.

**Odstępstwo od pierwotnego planu (decyzja właściciela):** zamiast Supabase — PostgreSQL na serwerze SEOHOST.
Dlatego w tym etapie **nie ma** Supabase Auth, Storage ani RLS. Odpowiedniki:
kontrola dostępu w kodzie serwera (`src/server/`), logowanie w etapie 10, pliki na dysku serwera w razie potrzeby.

Nie wykonano żadnej migracji na serwerze produkcyjnym.

## Wyniki weryfikacji

Źródło: GitHub Actions, przebieg `45440391702` (commit `750b7a2`), Node.js 24, PostgreSQL 16 (kontener testowy).
Wszystkie kroki: kod wyjścia 0.

| Kontrola                                                                           | Wynik                                                       |
| ---------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `pnpm install --frozen-lockfile`                                                   | **VERIFIED**                                                |
| `pnpm db:generate` — migracja SQL wygenerowana ze schematu i zapisana w `drizzle/` | **VERIFIED**                                                |
| `pnpm db:check` — spójność migracji                                                | **VERIFIED**                                                |
| `pnpm db:migrate` na pustej bazie, dwa razy (drugie uruchomienie nic nie zmienia)  | **VERIFIED**                                                |
| `pnpm test:db` — baza czyszczona do zera, migracje od początku, testy ograniczeń   | **VERIFIED** — 20/20                                        |
| `pnpm lint`, `pnpm format:check`, `pnpm typecheck`                                 | **VERIFIED**                                                |
| `pnpm test` — testy jednostkowe                                                    | **VERIFIED** — 16 plików, 86/86                             |
| `pnpm build` + brak sekretów w plikach przeglądarki                                | **VERIFIED**                                                |
| `pnpm test:e2e`                                                                    | **VERIFIED** — 35/35                                        |
| Migracja na PostgreSQL w SEOHOST                                                   | **NOT VERIFIED** — wymaga osobnej zgody i dostępu do panelu |
| Wersja PostgreSQL na SEOHOST (wymagane ≥ 13)                                       | **NOT VERIFIED** — do sprawdzenia w DirectAdmin             |

Pierwsze uruchomienie CI zatrzymało się na kontroli formatowania (Prettier inaczej formatował jeden plik testów
w drugim przebiegu). Poprawione przez przepisanie kilku wywołań; logika testów bez zmian.

## Co sprawdzają testy bazy (20)

- Rekord domenowy musi mieć encję tego samego rodzaju; usunięcie encji usuwa rekord.
- Alias zapisuje się raz na znormalizowaną nazwę.
- Nie da się oznaczyć do indeksowania rekordu nieopublikowanego; opublikowany może pozostać nieindeksowany (cienka strona).
- Opublikowany set musi mieć datę publikacji; slug musi mieć poprawny format.
- Jeden set może mieć źródła na kilku platformach; to samo nagranie nie może trafić do dwóch setów;
  różne wykonania o tej samej nazwie są osobnymi setami; adresy źródeł tylko https.
- Wpis „identified” wymaga utworu; `officially_confirmed` tylko dla zidentyfikowanego; pozycje w tracklistcie unikalne.
- Daty edycji festiwalu w dobrej kolejności; scena ma dokładnie jednego „rodzica”.
- Podobne nazwy trafiają do kolejki `pending` i **nic nie jest scalane**; para różnych rodzajów lub ten sam rekord jest odrzucana.
- Scalenie tylko z powodem, zapisane w dzienniku; nie da się scalić rekordu z samym sobą, dwa razy
  ani do rekordu, który sam został scalony.

Dodatkowo testy jednostkowe: normalizacja nazw (diakrytyki, „&”, polskie i skandynawskie litery, cyrylica)
oraz rozpoznawanie encji (link / review / new).

## Wersje

| Pakiet               | Wersja                                               |
| -------------------- | ---------------------------------------------------- |
| drizzle-orm          | 0.45.4 (stabilna linia; 1.0 jest dopiero w fazie RC) |
| drizzle-kit          | 0.31.11                                              |
| pg (sterownik)       | 8.23.1                                               |
| PostgreSQL w testach | 16                                                   |

## Nowe / zmienione pliki

- `src/server/db/schema/` — `enums.ts`, `columns.ts`, `entities.ts`, `catalog.ts`, `dj-sets.ts`, `index.ts`
- `src/server/db/client.ts` (połączenie, pula 5), `src/server/db/types.ts` (typy)
- `src/server/entities/resolution.ts`, `src/server/entities/registry.ts`
- `src/lib/text/normalize.ts`
- `drizzle/0000_oval_invaders.sql` + `drizzle/meta/` (wygenerowane)
- `drizzle.config.ts`, `vitest.db.config.mts`, `tests/db/`
- `src/server/db/schema.db.test.ts`, testy jednostkowe normalizacji i rozpoznawania
- `.github/workflows/ci.yml` (PostgreSQL w CI, generowanie i test migracji)
- `docs/BAZA-DANYCH.md` (opis modelu po polsku)

## Decyzje

- **Drizzle ORM** zamiast Prismy: czysty JavaScript bez binarnego silnika (ważne na hostingu współdzielonym),
  czytelne migracje SQL, typy TypeScript prosto ze schematu.
- **Normalizacja nazw w kodzie, nie w rozszerzeniach PostgreSQL** — nie wiemy, czy SEOHOST pozwala instalować rozszerzenia.
- **Wpisy tracklisty przechowują surowy tekst** obok powiązania z utworem — import (etap 04) może zapisywać propozycje
  bez tworzenia niepotwierdzonych utworów.
- **Migracje generuje CI** i zapisuje je w repozytorium; w pull requestach zmiana schematu bez migracji blokuje build.

## Ryzyka

- Wersja PostgreSQL i limity połączeń na SEOHOST nie są jeszcze sprawdzone.
- Brak automatycznego „cofania” migracji (Drizzle nie ma migracji w dół) — przed migracją produkcyjną kopia bazy.
- Zmiana nazwy kolumny w przyszłości wymaga ręcznego przygotowania migracji (drizzle-kit pyta interaktywnie, czego CI nie zrobi).

## Rekomendacja

Etap 03 spełnia kryteria akceptacji: schemat jest znormalizowany, ma ograniczenia i indeksy; dostęp do danych
chroni warstwa serwera (zamiast RLS); migracje działają od pustej bazy; niepewne encje nie są automatycznie scalane.
Rekomenduję akceptację.

Przed pierwszym wdrożeniem bazy: w DirectAdmin utworzyć bazę PostgreSQL i użytkownika, sprawdzić wersję serwera,
zastosować migracje po wykonaniu kopii.
