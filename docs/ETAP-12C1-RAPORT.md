# ETAP 12C1 — instalacja i pełna weryfikacja techniczna (raport)

Data: 2026-11-25. Końcowa weryfikacja: przebieg `45647726881` (workflow „Full verification”),
commit `c457637`. Pełny raport z wyjściem każdej komendy jest na gałęzi `ci-reports`
(`verification-report.md`).

## Gdzie i jak sprawdzano

Zgodnie z Twoją decyzją nic nie działa na Twoich komputerach. Weryfikacja idzie w GitHub Actions,
w nowym workflow `.github/workflows/verify.yml` (uruchamianym ręcznie):

- Każda komenda jest uruchamiana osobno. Prawdziwy kod wyjścia i ostatnie 25 linii wyniku trafiają
  do raportu.
- Jedyna baza to jednorazowy PostgreSQL w kontenerze CI.
- **Nic nie zostało wdrożone, DNS się nie zmienił, na produkcji nie zastosowano żadnej migracji.**

**Supabase:** projekt go nie używa (decyzja: PostgreSQL na SEOHOST). Testy E2E działają więc na
prawdziwej testowej bazie PostgreSQL w CI. Nie ma testów zależnych od Supabase, które trzeba by
oznaczyć jako NOT VERIFIED.

## Wersje narzędzi

| Narzędzie          | Wersja                   |
| ------------------ | ------------------------ |
| System (runner CI) | Ubuntu 26.04.1 LTS       |
| Node.js            | v24.22.3 (wymagane ≥ 22) |
| pnpm               | 10.34.9                  |
| PostgreSQL         | 16.16                    |
| Next.js            | 16.4.6                   |
| React              | 19.3.1                   |
| TypeScript         | 5.9.3 (strict)           |
| Drizzle ORM        | 0.45.4                   |
| pg                 | 8.23.1                   |
| Zod                | 4.6.7                    |
| Tailwind CSS       | 4.3.5                    |
| Vitest             | 5.1.1                    |
| Playwright         | 1.65.1                   |
| nodemailer         | 10.6.1                   |

## Wyniki (przebieg końcowy)

| #   | Komenda                                                              | Kod wyjścia | Wynik                                     |
| --- | -------------------------------------------------------------------- | ----------- | ----------------------------------------- |
| 1   | `pnpm install --frozen-lockfile`                                     | 0           | VERIFIED — lockfile prawdziwy i kompletny |
| 2   | `pnpm lint`                                                          | 0           | VERIFIED                                  |
| 3   | `pnpm format:check`                                                  | 0           | VERIFIED                                  |
| 4   | `pnpm typecheck`                                                     | 0           | VERIFIED                                  |
| 5   | `pnpm test`                                                          | 0           | VERIFIED — 316 testów                     |
| 6   | `pnpm db:check`                                                      | 0           | VERIFIED                                  |
| 7   | `pnpm db:generate` (brak nowej migracji = schemat i migracje zgodne) | 0           | VERIFIED                                  |
| 8   | `pnpm db:migrate` na pustej bazie                                    | 0           | VERIFIED — 9 migracji (0000–0008)         |
| 9   | `pnpm db:migrate` ponownie (idempotentność)                          | 0           | VERIFIED                                  |
| 10  | `pnpm test:db` (testy SQL na PostgreSQL)                             | 0           | VERIFIED — 113 testów                     |
| 11  | `pnpm build`                                                         | 0           | VERIFIED                                  |
| 12  | `.next/standalone` kompletny (`server.js`, `.next/static`, `public`) | 0           | VERIFIED — 51 MB                          |
| 13  | brak plików `.env*` w paczce standalone                              | 0           | VERIFIED                                  |
| 14  | sekret serwera nie trafia do plików przeglądarki                     | 0           | VERIFIED                                  |
| 15  | serwer standalone startuje i odpowiada na `/api/health`              | 0           | VERIFIED                                  |
| 16  | instalacja przeglądarki Playwright                                   | 0           | VERIFIED                                  |
| 17  | `pnpm test:e2e`                                                      | 0           | VERIFIED — 102 testy                      |
| 18  | `pnpm audit --prod`                                                  | 0           | VERIFIED — 0 znanych podatności           |

Sprawdzenie sekretu (14): build dostaje fałszywe hasło do bazy, a skrypt przeszukuje wszystkie pliki
dla przeglądarki. Tak samo działa to w zwykłym CI przy każdym pushu.

## Poprawki z tego etapu

| Problem (rzeczywisty wynik)                                                                                                         | Poprawka                                                                               |
| ----------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `pnpm audit --prod`: **20 podatności** (4 high, 15 moderate, 1 low), wszystkie w `nodemailer` 7.x (m.in. wstrzykiwanie komend SMTP) | aktualizacja do `nodemailer` 10.6.1; ponowny audyt: 0, wszystkie testy zielone         |
| `pnpm format:check` w pierwszym przebiegu: kod 1, bo pliki raportu leżały w katalogu projektu                                       | raport zapisywany poza repozytorium (`/tmp`); kod aplikacji był sformatowany poprawnie |
| `docs/BAZA-DANYCH.md` nie opisywał tabel z etapów 09–12 (luka z 12A)                                                                | dopisane tabele kont, zgłoszeń, linków, odtworzeń, polubień i dziennika                |

Strict mode zostaje włączony, żaden test nie został usunięty, zabezpieczenia nie zostały osłabione.

## Zmienione pliki

- `.github/workflows/verify.yml` — nowy workflow pełnej weryfikacji z raportem.
- `package.json`, `pnpm-lock.yaml` — `nodemailer` ^10.1.4. Lockfile wygenerował CI.
- `docs/BAZA-DANYCH.md` — aktualny opis tabel i zadania porządkowego.
- `docs/ETAP-12C1-RAPORT.md` — ten raport.

## Ryzyka

- **Wysyłka maili przez SMTP z nodemailer 10:** E2E testują maile w trybie zapisu do pliku. Połączenie
  z `mail.taleofmusic.com` sprawdzimy dopiero przy wdrożeniu (NOT VERIFIED).
- **Serwer SEOHOST:** wersja Node, dostęp do PostgreSQL, limit połączeń i działanie standalone na
  hostingu nie są jeszcze sprawdzone (NOT VERIFIED).
- **Migracje 0000–0008:** sprawdzone na pustym PostgreSQL 16. SEOHOST może mieć inną wersję
  PostgreSQL. Potrzebna jest co najmniej 13 (rozszerzenia nie są wymagane).
- **Limity zapytań w pamięci:** działają przy jednym procesie i zerują się przy restarcie.
  Na start wystarczy.
- **Cron:** zadanie `/api/maintenance` musi działać codziennie (YouTube po 30 dniach, skróty odtworzeń
  po 2 dniach). Bez niego dane zostają w bazie dłużej, niż obiecuje polityka prywatności.
- **Strony prawne:** brak nazwy i adresu operatora. Do uzupełnienia przed publikacją.

## Rekomendacja

Kod jest gotowy technicznie do wdrożenia testowego. Proponowany zakres 12C2 (po Twojej zgodzie):

1. W DirectAdmin: baza PostgreSQL (sprawdzić wersję), aplikacja Node.js ze standalone, zmienne
   środowiskowe. Hasła i klucze (baza, SMTP, `YOUTUBE_API_KEY`) wpisujesz Ty.
2. Zastosowanie migracji na nowej, pustej bazie produkcyjnej, za Twoją osobną zgodą.
3. Cron `/api/maintenance` z `MAINTENANCE_TOKEN`.
4. Test dymny na żywo: strona główna, dodanie seta, logowanie e-mailem (prawdziwy SMTP), panel admina.
5. Uzupełnienie operatora na stronach prawnych przed otwarciem dla wyszukiwarek.
