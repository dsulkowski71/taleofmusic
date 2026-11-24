# Raport — Etap 01: Fundament projektu i architektura

Data: 2026-11-24 · Repozytorium: `dsulkowski71/taleofmusic` (prywatne), gałąź `main`

## Podsumowanie

Fundament TALEOFMUSIC.COM jest gotowy i zweryfikowany automatycznie w GitHub Actions (Linux, Node.js 24).
Nie wykonano żadnego wdrożenia ani zmian na serwerze SEOHOST.

**Zmiana względem pierwotnego planu:** na decyzję właściciela **nie używamy Supabase**.
Baza danych będzie działać na serwerze SEOHOST (PostgreSQL — rekomendowany — lub MySQL).
Pakiety i klienci Supabase zostały usunięci; przygotowana jest walidowana, wyłącznie serwerowa zmienna `DATABASE_URL`.

## Wyniki weryfikacji

Źródło: GitHub Actions, przebieg `45433248912` (commit `c5ee616`), runner `ubuntu-latest`.
Każdy krok zakończył się kodem wyjścia 0.

| Kontrola                                  | Komenda                                                                          | Wynik                                                                                         |
| ----------------------------------------- | -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Instalacja zależności, prawdziwy lockfile | `pnpm install --frozen-lockfile`                                                 | **VERIFIED** — `pnpm-lock.yaml` wygenerowany przez pnpm w CI i zapisany w repozytorium        |
| Lint                                      | `pnpm lint` (`eslint . --max-warnings 0`)                                        | **VERIFIED** — 0 błędów, 0 ostrzeżeń                                                          |
| Formatowanie                              | `pnpm format:check`                                                              | **VERIFIED**                                                                                  |
| TypeScript (strict)                       | `pnpm typecheck` (`next typegen && tsc --noEmit`)                                | **VERIFIED** — 0 błędów                                                                       |
| Testy jednostkowe                         | `pnpm test` (Vitest)                                                             | **VERIFIED** — 8 plików, 25/25 testów                                                         |
| Build produkcyjny                         | `pnpm build` (+ `scripts/prepare-standalone.mjs`)                                | **VERIFIED** — `.next/standalone` z `server.js`, statyki i `public`                           |
| Sekrety poza bundlem klienta              | `grep` testowego sekretu `DATABASE_URL` w `.next/static`                         | **VERIFIED** — sekret nie występuje w plikach dla przeglądarki                                |
| Testy end-to-end                          | `pnpm test:e2e` (Playwright, Chromium, serwer `node .next/standalone/server.js`) | **VERIFIED** — 4/4 (strona główna, `/api/health`, 404, nagłówki bezpieczeństwa)               |
| Paczka do wdrożenia                       | artefakt `standalone-build`                                                      | **VERIFIED** — ok. 40 MB                                                                      |
| Uruchomienie na SEOHOST                   | —                                                                                | **NOT VERIFIED** — wdrożenie to osobny etap, wymaga zgody                                     |
| Połączenie z bazą danych                  | —                                                                                | **NOT VERIFIED** — baza jeszcze nie istnieje (`/api/health` → `"database": "not_configured"`) |

## Wersje narzędzi i zależności (rozwiązane w CI)

| Narzędzie                                   | Wersja                                                      |
| ------------------------------------------- | ----------------------------------------------------------- |
| Node.js (CI)                                | 24.22.3                                                     |
| pnpm                                        | 10.34.9                                                     |
| Next.js                                     | 16.4.6                                                      |
| React / React DOM                           | 19.3.1                                                      |
| TypeScript                                  | 5.9.3                                                       |
| Tailwind CSS / @tailwindcss/postcss         | 4.3.5                                                       |
| shadcn/ui (Radix Slot, CVA, tailwind-merge) | @radix-ui/react-slot 1.5.0, cva 0.7.1, tailwind-merge 3.7.1 |
| Lucide React                                | 1.79.0                                                      |
| Zod                                         | 4.6.7                                                       |
| React Hook Form / @hookform/resolvers       | 7.92.0 / 5.9.2                                              |
| Vitest / @vitejs/plugin-react / jsdom       | 5.1.1 / 6.3.0 / 27.4.0                                      |
| Testing Library (react / jest-dom)          | 16.3.3 / 6.9.1                                              |
| Playwright                                  | 1.65.1                                                      |
| ESLint / eslint-config-next                 | 9.39.5 / 16.4.6                                             |
| Prettier / prettier-plugin-tailwindcss      | 3.10.1 / 0.8.1                                              |

## Poprawki wykonane w trakcie etapu

1. **ESLint 10 → 9.** Wtyczki z `eslint-config-next` (react, jsx-a11y, import) deklarują zgodność tylko z ESLint ≤ 9.
   ESLint 9 nie dostaje już aktualizacji — wrócimy do 10, gdy Next.js zaktualizuje wtyczki.
2. **@testing-library/jest-dom 6.10.0 → 6.9.1** — wersja 6.10.0 została wycofana przez autorów (zmiany łamiące).
3. **Supabase usunięty** (decyzja właściciela) — zastąpiony zmienną `DATABASE_URL` z walidacją;
   błędy walidacji nie wypisują wartości (ochrona haseł), co sprawdza test.
4. **Kontrola wycieku sekretów** dodana do CI.
5. Formatowanie i lockfile zatwierdzane automatycznie przez CI (commity `github-actions[bot]`).

## Struktura

```
.github/workflows/ci.yml   weryfikacja przy każdym pushu + paczka standalone
docs/                      dokumentacja właściciela i raporty etapów
e2e/                       testy end-to-end
scripts/                   przygotowanie paczki standalone
src/app/                   App Router: strony, layout, /api/health, robots, sitemap, ikona
src/components/ui/         komponenty shadcn/ui
src/components/layout/     nagłówek, stopka
src/config/                konfiguracja strony, zmienne środowiskowe (publiczne i serwerowe)
src/features/              miejsce na moduły domenowe
src/lib/                   błędy, SEO, walidacja
src/services/              logika biznesowa (testowalna bez serwera)
src/types/                 wspólne typy
tests/                     konfiguracja testów jednostkowych
```

Względem planu: katalog `src/server` (kod wyłącznie serwerowy — połączenie z bazą, repozytoria)
powstanie w etapie bazy danych, a `src/hooks` i `public` — przy pierwszych plikach (bez pustych katalogów).
Testy jednostkowe leżą obok testowanego kodu (`*.test.ts`), testy E2E w `e2e/`.

## Decyzje architektoniczne

- **Hosting:** `output: "standalone"` — samodzielny serwer Node.js dla DirectAdmin (Passenger/CloudLinux).
  Bez Vercel, Dockera, Redisa, osobnego serwera Pythona i workerów.
- **Build poza hostingiem:** w GitHub Actions na Linuksie; na SEOHOST trafia tylko gotowa paczka
  (konto współdzielone ma za mało pamięci na build, a pakiety natywne muszą pasować do Linuksa).
- **Baza danych na SEOHOST** zamiast Supabase — szczegóły i konsekwencje w `docs/ARCHITEKTURA.md`.
- **SEO:** nazwa marki nigdy w tytułach SEO; canonical, Open Graph, robots i sitemap z jednego miejsca.

## Wpływ zmiany Supabase → baza na serwerze na kolejne etapy planu

Plan etapów 01–12C1 zakłada Supabase. Proponowane odpowiedniki (do akceptacji przy danym etapie):

| Element planu                                     | Zamiennik na serwerze SEOHOST                                                                                      |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Supabase Postgres (etap 03)                       | PostgreSQL w DirectAdmin + narzędzie do migracji i typów (np. Drizzle ORM)                                         |
| RLS (etapy 03, 10, 11)                            | kontrola dostępu w kodzie serwera (każde zapytanie przez warstwę `src/server`); opcjonalnie RLS w PostgreSQL       |
| Supabase Auth, logowanie linkiem e-mail (etap 10) | biblioteka logowania działająca na naszej bazie (np. Better Auth lub Auth.js) + wysyłka e-maili przez SMTP SEOHOST |
| Supabase Storage                                  | pliki na dysku serwera poza katalogiem aplikacji                                                                   |
| Service-role key                                  | jedno serwerowe `DATABASE_URL`, nigdy w przeglądarce (sprawdzane w CI)                                             |
| Testowe Supabase w E2E (12C1)                     | testowa baza PostgreSQL uruchamiana w GitHub Actions                                                               |

## Ryzyka

- **Mechanizm Node.js w DirectAdmin:** część instalacji używa Nginx Unit, który jest słabo zgodny z Next.js.
  Szlakomania.pl działa na tym samym hostingu, więc ryzyko jest niskie — do sprawdzenia przy wdrożeniu.
- **CloudLinux i `node_modules`:** panel tworzy własny link `node_modules`, co może kolidować z paczką standalone.
- **Limit PostgreSQL w pakiecie:** podstawowe pakiety SEOHOST mają mniej baz PostgreSQL niż MySQL — sprawdzimy w panelu.
- **ESLint 9 bez wsparcia** — tymczasowo, do aktualizacji `eslint-config-next`.

## Rekomendacja

Etap 01 spełnia kryteria akceptacji. Rekomenduję akceptację i przejście do Etapu 02 (system wizualny i interfejs).
Przed etapem z bazą danych: sprawdzenie w DirectAdmin, czy pakiet ma PostgreSQL.
