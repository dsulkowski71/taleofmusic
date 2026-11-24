# Raport — Etap 02: System wizualny i główny interfejs

Data: 2026-11-24 · Repozytorium: `dsulkowski71/taleofmusic`, gałąź `main`

## Podsumowanie

Powstał responsywny, dostępny z klawiatury interfejs portalu po angielsku: system wizualny (czerń + żółty),
nawigacja Discover / DJ Sets / Artists / Festivals / Tracks / ID Hunter, strona główna z jednym polem
do wyszukiwania i dodawania DJ-setu z linku, strony sekcji z pustymi stanami oraz zestaw komponentów wielokrotnego użytku.
Nie ma w nim żadnych fikcyjnych danych — sekcje pokazują uczciwe puste stany, bo baza jeszcze nie istnieje.

Decyzja właściciela z tego etapu: **baza danych PostgreSQL na serwerze SEOHOST** (zamiast Supabase).

## Wyniki weryfikacji

Źródło: GitHub Actions, przebieg `45437643047` (commit `40c2123`), `ubuntu-latest`, Node.js 24. Wszystkie kroki: kod wyjścia 0.

| Kontrola                                                         | Wynik                                                                  |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `pnpm install --frozen-lockfile`                                 | **VERIFIED**                                                           |
| `pnpm lint` (0 ostrzeżeń)                                        | **VERIFIED**                                                           |
| `pnpm format:check`                                              | **VERIFIED**                                                           |
| `pnpm typecheck`                                                 | **VERIFIED**                                                           |
| `pnpm test` — testy jednostkowe                                  | **VERIFIED** — 14 plików, 68/68                                        |
| `pnpm build`                                                     | **VERIFIED** — 14 stron                                                |
| Brak sekretów serwera w plikach przeglądarki                     | **VERIFIED**                                                           |
| `pnpm test:e2e` — Playwright na serwerze standalone              | **VERIFIED** — 35/35                                                   |
| Dostępność (axe-core, WCAG 2.2 AA) na 10 stronach                | **VERIFIED** — 0 problemów poważnych i krytycznych                     |
| Brak przewijania w poziomie na telefonie (375 px) na 10 stronach | **VERIFIED**                                                           |
| Wyszukiwanie bez JavaScriptu                                     | **VERIFIED**                                                           |
| Zrzuty ekranu (desktop 1280 px i mobile 375 px, 5 stron)         | **VERIFIED** — obejrzane; gałąź `ci-screenshots`                       |
| Przegląd na prawdziwych urządzeniach i czytnikach ekranu         | **NOT VERIFIED** — testy automatyczne nie zastępują ręcznego przeglądu |

Pierwszy przebieg testów E2E miał 4 błędy — wszystkie w samych testach (zbyt szerokie wyszukiwanie elementów:
łapały też linki ze stopki i ukryty komunikat Next.js). Poprawione przez zawężenie testów; kod aplikacji bez zmian.

## Co zostało zbudowane

### System wizualny

- Kolory: czerń `#000000`, powierzchnie `#151515`, żółty sygnałowy `#FFD400`, tekst `#F2F2EE`, szary `#8C8C8C`, błąd `#FF5A4F`.
  Kierunek inspirowany rejw.pl, bez kopiowania identyfikacji ani układu.
- Typografia: jedna rodzina **Archivo** w dwóch szerokościach — szeroka (125%) w nagłówkach jak na plakatach imprez, normalna w tekście.
- Jeden wyraźny styl fokusu klawiatury (żółta obwódka), szanowanie ustawienia „ogranicz animacje”.

### Główny interfejs

- **Nagłówek:** logo, nawigacja (oznacza bieżącą sekcję), ikona wyszukiwania, na telefonie menu rozwijane
  (Enter/Spacja otwiera, Escape zamyka i wraca do przycisku, zamyka się po wyborze sekcji).
- **Link „Skip to content”** jako pierwszy element dla klawiatury.
- **Strona główna:** nagłówek „Find every track in the set.” i pole, które rozpoznaje intencję —
  tekst → przycisk _Search_, link YouTube/SoundCloud/Mixcloud → przycisk _Add this set_ i komunikat o rozpoznanej platformie.
  Pod spodem lista sekcji do przeglądania.
- **Strony sekcji** (`/discover`, `/sets`, `/artists`, `/festivals`, `/tracks`, `/id-hunter`) z pustymi stanami
  wskazującymi następny krok (_Add a DJ set_).
- **`/search`** — wyniki (obecnie zawsze puste, bo katalog jest pusty) i stan ładowania ze szkieletami.
- **`/sets/new`** — sprawdza link ponownie na serwerze, pokazuje rozpoznaną platformę i jasno informuje,
  że import jeszcze nie działa i nic nie zostało zapisane.
- **Strona 404 i błędu** z opisem, co się stało, i drogą dalej.

### Komponenty wielokrotnego użytku

`Button`, `Input`, `FormMessage`, `Skeleton`, `PageHeader`, `EmptyState`, `ErrorState`, `MainNav`, `MobileNav`,
`Omnibox` (formularz: React Hook Form + Zod), `SetCard` + `SetCardSkeleton` (gotowe na etap 05 — pokazują
tylko potwierdzone dane: data i wydarzenie pojawiają się wyłącznie, gdy są znane).

### Logika

- `src/features/dj-sets/platforms.ts` — rozpoznawanie linków do setów. Tylko analiza tekstu, **bez pobierania adresu**
  (pobieranie z ochroną SSRF należy do etapu 04). Odrzuca: inne serwisy, podrobione domeny (`youtube.com.evil.example`),
  protokoły inne niż http/https, dane logowania w adresie, niestandardowe porty, zbyt długie adresy,
  strony profili zamiast pojedynczego seta.
- `src/features/search/omnibox-schema.ts` — walidacja pola (komunikaty po angielsku), limit 200 znaków dla wyszukiwania.

## SEO

- Strony sekcji, wyszukiwarka i `/sets/new` mają `noindex` i nie trafiają do sitemapy (są puste lub techniczne) — sprawdzane w E2E.
- Tytuły SEO bez nazwy marki.

## Zmienione / nowe pliki (najważniejsze)

- `src/app/`: `globals.css`, `layout.tsx`, `page.tsx`, `error.tsx`, `not-found.tsx`, nowe: `discover/`, `sets/`, `sets/new/`,
  `artists/`, `festivals/`, `tracks/`, `id-hunter/`, `search/` (+ `loading.tsx`)
- `src/components/`: `layout/` (header, footer, main-nav, mobile-nav, page-header), `feedback/` (empty-state, error-state),
  `ui/` (button, input, form-message, skeleton)
- `src/config/navigation.ts`, `src/features/dj-sets/`, `src/features/search/`
- `e2e/interface.spec.ts`, `e2e/screenshots.spec.ts`, `.github/workflows/ci.yml`
- Nowa zależność deweloperska: `@axe-core/playwright` 4.14.1 (automatyczne testy dostępności — kryterium tego etapu).

## Ryzyka i uwagi

- Wyszukiwarka zawsze zwraca pusty wynik — zgodnie z prawdą, bo katalog jest pusty. Prawdziwe wyszukiwanie: etap 08.
- _Add this set_ prowadzi do strony z informacją, że import jeszcze nie działa — prawdziwy import: etap 04.
- Zrzuty ekranu są publikowane przez CI do gałęzi `ci-screenshots` (nadpisywana przy każdym pushu, nie trafia do `main`),
  bo pobieranie artefaktów GitHuba jest z mojego środowiska zablokowane.

## Rekomendacja

Etap 02 spełnia kryteria akceptacji (główne akcje są oczywiste, widoki działają na desktopie i telefonie,
komponenty są dostępne i wielokrotnego użytku). Rekomenduję akceptację.

Następny w planie jest **Etap 03 — model danych**: w nowej wersji PostgreSQL na SEOHOST zamiast Supabase.
Do jego testów schemat i migracje sprawdzę na testowej bazie PostgreSQL uruchamianej w GitHub Actions —
bez dotykania serwera produkcyjnego.
