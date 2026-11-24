# TALEOFMUSIC.COM

Portal muzyki elektronicznej: DJ-sety, tracklisty, utwory, artyści, festiwale i wydarzenia.
Ten dokument jest dla właściciela projektu (po polsku). Wszystko, co widzi użytkownik strony, jest po angielsku.

> **Etap 01 — fundamenty techniczne.** Moduły portalu nie są jeszcze zaimplementowane.

## Technologie

| Obszar                 | Narzędzie                                                                                  |
| ---------------------- | ------------------------------------------------------------------------------------------ |
| Framework              | Next.js 16 (App Router), React 19                                                          |
| Język                  | TypeScript (tryb `strict` + `noUncheckedIndexedAccess`)                                    |
| Menedżer pakietów      | pnpm 10                                                                                    |
| Style i UI             | Tailwind CSS 4, shadcn/ui (Radix), Lucide React                                            |
| Formularze i walidacja | React Hook Form, Zod 4                                                                     |
| Baza danych            | PostgreSQL na serwerze SEOHOST, Drizzle ORM + sterownik `pg` (opis: `docs/BAZA-DANYCH.md`) |
| Testy                  | Vitest + Testing Library (jednostkowe), Playwright (end-to-end)                            |
| Jakość kodu            | ESLint 9 (flat config, `eslint-config-next`), Prettier                                     |
| CI                     | GitHub Actions                                                                             |

## Wymagania

- Node.js ≥ 22 (CI i SEOHOST: Node.js 24)
- pnpm 10 (`corepack enable` albo `npm i -g pnpm`)

## Uruchomienie

```bash
pnpm install
cp .env.example .env.local      # uzupełnij wartości
pnpm dev                        # http://localhost:3000
```

## Skrypty

| Skrypt                                         | Co robi                                                                          |
| ---------------------------------------------- | -------------------------------------------------------------------------------- |
| `pnpm dev`                                     | serwer deweloperski                                                              |
| `pnpm build`                                   | build produkcyjny + przygotowanie paczki `.next/standalone`                      |
| `pnpm start`                                   | uruchamia serwer produkcyjny z `.next/standalone/server.js` (tak jak na SEOHOST) |
| `pnpm lint`                                    | ESLint (0 ostrzeżeń dopuszczalnych)                                              |
| `pnpm typecheck`                               | generuje typy Next.js i sprawdza TypeScript                                      |
| `pnpm format` / `format:check`                 | Prettier — formatowanie / kontrola                                               |
| `pnpm test`                                    | testy jednostkowe (Vitest)                                                       |
| `pnpm test:e2e`                                | testy end-to-end (Playwright) — wymagają wcześniejszego `pnpm build`             |
| `pnpm test:db`                                 | testy bazy na jednorazowym PostgreSQL (`TEST_DATABASE_URL`)                      |
| `pnpm db:generate` / `db:check` / `db:migrate` | migracje bazy (migracja produkcyjna tylko po zgodzie)                            |
| `pnpm check`                                   | lint + typecheck + testy + build                                                 |

## Struktura katalogów

```
.github/workflows/ci.yml  automatyczna weryfikacja przy każdym pushu
docs/                     dokumentacja dla właściciela (architektura, wdrożenie)
e2e/                      testy end-to-end Playwright
public/                   pliki statyczne (powstanie przy pierwszych obrazach)
scripts/                  skrypty pomocnicze (przygotowanie paczki standalone)
src/
  app/                    routing App Router: strony, layout, API (/api/health), robots, sitemap
  components/
    ui/                   komponenty shadcn/ui (Button, Input, Skeleton…)
    layout/               nagłówek, nawigacja, stopka, nagłówek strony
    feedback/             puste stany i komunikaty błędów
  config/                 konfiguracja strony i zmiennych środowiskowych (walidacja Zod)
  features/               przyszłe moduły domenowe (DJ Sets, Tracklists, Artists...)
  lib/                    narzędzia: błędy, SEO, walidacja
  server/                 kod wyłącznie serwerowy: baza (schemat, klient), rejestr encji
  services/               logika biznesowa niezależna od UI
  types/                  wspólne typy TypeScript
tests/                    konfiguracja testów jednostkowych
```

Katalog `src/hooks` powstanie przy pierwszym własnym hooku React (zgodnie z zasadą: bez pustych plików).
Szczegóły: [docs/ARCHITEKTURA.md](docs/ARCHITEKTURA.md). Raporty etapów: `docs/ETAP-XX-RAPORT.md`.

## Zmienne środowiskowe

Opisane w [.env.example](.env.example). Prawdziwe klucze trzymamy tylko w `.env.local` (lokalnie),
w sekretach GitHub i w panelu DirectAdmin — nigdy w repozytorium.

## Wdrożenie na SEOHOST

Instrukcja i ograniczenia: [docs/WDROZENIE-SEOHOST.md](docs/WDROZENIE-SEOHOST.md).
