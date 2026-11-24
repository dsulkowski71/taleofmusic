# Raport — Etap 05: Publiczne strony DJ-setów i SEO

Data: 2026-11-24 · Repozytorium: `dsulkowski71/taleofmusic`, gałąź `main`

## Podsumowanie

Opublikowany set ma publiczną stronę `/sets/[slug]`, renderowaną na serwerze z bazy przy każdym wejściu.
Strona pokazuje wyłącznie dane zatwierdzone przez redakcję: nazwę, wykonawców, wydarzenie / festiwal / scenę / venue
i datę (tylko gdy są powiązane), źródła, odtwarzacz i tracklistę — wyraźnie opisaną jako jeszcze niezweryfikowana.

Indeksowanie decyduje automatyczna ocena jakości; szkice, strony niepubliczne, cienkie i scalone (duplikaty) mają `noindex`
i nie trafiają do sitemapy. Adresy są stałe; zmiana adresu i scalenie duplikatu zostawiają trwałe przekierowanie.

## Wyniki weryfikacji

Źródło: GitHub Actions, przebieg `45468123207` (commit `d52d609`), Node.js 24, PostgreSQL 16 (testowy). Kod wyjścia 0.

| Kontrola                                                               | Wynik                                                                                               |
| ---------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Lint, formatowanie, typecheck                                          | **VERIFIED**                                                                                        |
| Testy jednostkowe                                                      | **VERIFIED** — 239/239 (m.in. tytuły, opis, indeksowalność, miniatury, adresy odtwarzaczy, JSON-LD) |
| Testy bazy                                                             | **VERIFIED** — 39/39 (strony publiczne, przekierowania, scalenia, sitemap, zarezerwowane adresy)    |
| Build + brak sekretów w plikach przeglądarki                           | **VERIFIED**                                                                                        |
| E2E                                                                    | **VERIFIED** — 50/50 (8 nowych dla stron setów)                                                     |
| SSR (strona czytelna bez JavaScriptu)                                  | **VERIFIED**                                                                                        |
| Canonical, tytuł bez marki, opis, Open Graph `music.playlist`, Twitter | **VERIFIED**                                                                                        |
| JSON-LD tylko z potwierdzonymi danymi (bez propozycji utworów)         | **VERIFIED**                                                                                        |
| `noindex` + brak w sitemapie dla cienkich stron, 404 dla szkiców       | **VERIFIED**                                                                                        |
| Stary adres → trwałe przekierowanie na nowy                            | **VERIFIED** (kod 308, patrz decyzje)                                                               |
| Dostępność strony seta (axe, WCAG 2.1 AA)                              | **VERIFIED** — 0 poważnych problemów                                                                |
| Zrzut ekranu strony seta                                               | **VERIFIED** — obejrzany                                                                            |
| Odtwarzacze z prawdziwych platform w przeglądarce                      | **NOT VERIFIED** — test sprawdza adres odtwarzacza, nie odtwarzanie                                 |
| Indeksowanie w Google / Search Console                                 | **NOT VERIFIED** — strona nie jest jeszcze wdrożona                                                 |

Po drodze dwa uruchomienia CI zakończyły się błędem: (1) znak U+2028 zapisany dosłownie w źródle serializatora JSON-LD
— Prettier zgłosił błąd składni; (2) ESLint: zwykły link `<a>` do strony aplikacji w jednym teście. Oba poprawione.

## SEO

| Element              | Reguła                                                                                                                                                                                  | Przykład                                                                |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Publiczna nazwa      | wpisana przez redakcję; tytuł z platformy tylko w `set_sources.original_title`                                                                                                          | `Agents Of Time – AME Club Brazil`                                      |
| H1                   | nazwa + „Tracklist” (bez podwajania)                                                                                                                                                    | `Agents Of Time – AME Club Brazil Tracklist`                            |
| Tytuł SEO            | bez myślników i separatorów, **bez nazwy marki**                                                                                                                                        | `Agents Of Time AME Club Brazil Tracklist`                              |
| Opis                 | tylko fakty: liczba utworów i ID, platformy; maks. 160 znaków, całe zdania                                                                                                              | `Tracklist of …: 24 tracks (3 ID). Listen on YouTube and SoundCloud. …` |
| Canonical            | bezwzględny adres `/sets/[slug]`                                                                                                                                                        |                                                                         |
| Open Graph / Twitter | `music.playlist`; obraz tylko z serwerów miniatur platform (i.ytimg.com, i*.sndcdn.com, thumbnailer.mixcloud.com)                                                                       |                                                                         |
| JSON-LD              | `MusicPlaylist` + `BreadcrumbList` tylko na stronach opublikowanych; utwory tylko potwierdzone (dziś brak — wszystkie są propozycjami); zabezpieczenie przed wstrzyknięciem `</script>` |                                                                         |

**Kiedy strona jest indeksowana** (`evaluateSetIndexability`): opublikowana, nie scalona, ma wykonawcę, ma źródło i co najmniej
**5 utworów z wykonawcą i tytułem**. Ocena przelicza się przy publikacji i każdej edycji opublikowanego seta.
W edytorze widać status („indexed” / „not indexed”) z powodami. Lista `/sets` jest indeksowana dopiero, gdy istnieje co najmniej
jedna indeksowalna strona seta. Sitemapa jest generowana z bazy przy każdym wejściu.

## Strona seta

- **Odtwarzacz ładowany po kliknięciu** (YouTube w trybie `youtube-nocookie`, SoundCloud, Mixcloud) — bez kliknięcia żadna
  platforma nie dostaje danych odwiedzającego; przy kilku źródłach tego samego wykonania — przełącznik. Adres odtwarzacza
  jest budowany na serwerze z zweryfikowanego id, więc nie da się nim osadzić obcej strony; iframe ma `sandbox`.
- **Tracklista**: pozycja, czas (dla YouTube czas jest linkiem otwierającym nagranie w tym momencie), wykonawca – tytuł (wersja),
  oznaczenie ID; komunikat „This tracklist hasn't been verified yet”. Utwór oficjalnie potwierdzony dostanie znacznik „Confirmed”.
- **Ścieżka nawigacji** (Home / DJ Sets / nazwa), sekcja „Listen on” z linkami do platform (`nofollow`).
- **Lista `/sets`**: opublikowane sety (bez szkiców i niepublicznych), najnowsze najpierw.

## Adresy (slug)

- Adres nie zmienia się przy edycji nazwy. W edytorze można go zmienić ręcznie — stary adres zostaje jako przekierowanie
  (tabela `slug_redirects`); można też wrócić do starego adresu.
- Scalony duplikat przekierowuje na set docelowy.
- Adresy zarezerwowane (`new`, `edit`, `admin`, `search`, `api`) nie są nadawane setom (np. set „New” dostaje `new-set`).

## Decyzje

- **Przekierowanie 308 zamiast 301.** Next.js dla trwałych przekierowań ze stron zwraca 308 („Permanent Redirect”).
  Google traktuje 308 tak samo jak 301 (przenosi sygnały rankingu). Uzyskanie dokładnie 301 wymagałoby dodatkowego zapytania
  do bazy przy każdym wejściu na stronę seta — uznałem, że nie warto. Do zmiany na życzenie.
- **Strony renderowane przy każdym wejściu** (bez cache), żeby publikacja i poprawki były widoczne od razu.
  Przy większym ruchu dodamy cache z odświeżaniem po zapisie.
- Strona „unlisted” (dostępna tylko przez link) — obsługiwana przez dane, w edytorze na razie nie ma takiego przełącznika.

## Ryzyka

- Brak cache: każda wizyta to kilka zapytań do bazy (pula 5 połączeń). Wystarczy na start; do obserwacji po wdrożeniu.
- Próg „5 utworów” jest arbitralny — łatwo go zmienić (`MIN_TRACKS_FOR_INDEXING`).
- Miniatury są ładowane bezpośrednio z serwerów platform (bez kopiowania), więc ich dostępność zależy od platform.

## Rekomendacja

Etap 05 spełnia kryteria akceptacji: SSR i metadane działają, canonical jest poprawny, JSON-LD zawiera tylko potwierdzone dane,
strony nieindeksowalne są wykluczone z indeksu i sitemapy. Rekomenduję akceptację.
