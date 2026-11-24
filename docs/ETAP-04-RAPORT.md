# Raport — Etap 04: Import DJ-setów i edytor tracklisty

Data: 2026-11-24 · Repozytorium: `dsulkowski71/taleofmusic`, gałąź `main`

## Podsumowanie

Działa przepływ: **wklejenie linku → rozpoznanie platformy → dozwolone dane z platformy (tytuł, opis, rozdziały,
tracklista platformy) → propozycja tracklisty → ręczna korekta w edytorze → zapis jako szkic → publikacja**.
YouTube, SoundCloud i Mixcloud obsługują osobne adaptery; nową platformę dodaje się kolejnym adapterem.

Nic z importu nie jest traktowane jako fakt: każdy wpis tracklisty zapisuje się jako `proposed` albo `unidentified` (ID),
nigdy jako potwierdzony. Publiczna nazwa seta jest wpisywana przez człowieka — tytuł z platformy jest tylko pokazywany
i zapisywany osobno (`set_sources.original_title`).

Bez ACRCloud, bez rozpoznawania audio, bez scrapowania 1001Tracklists.

### Założenia przyjęte bez osobnej decyzji (do zmiany na życzenie)

- **Edytor `/admin` chroni login i hasło (HTTP Basic)** do czasu kont użytkowników (etap 10). Bez ustawionych
  `ADMIN_USERNAME` i `ADMIN_PASSWORD` edytor jest wyłączony (404). Hasło: min. 16 znaków.
- **YouTube bez klucza API** pobiera tylko tytuł i miniaturkę (oEmbed). Po ustawieniu `YOUTUBE_API_KEY`
  dochodzi opis, z którego powstaje propozycja tracklisty — kod jest gotowy i przetestowany.
- **Serwer SEOHOST nietknięty** — wszystko zweryfikowane na testowej bazie w GitHub Actions.

## Wyniki weryfikacji

Źródło: GitHub Actions, przebieg `45459103580` (commit `aed282f`) i `45459698301` (commit `d30dfb9`,
dodany zrzut ekranu edytora), Node.js 24, PostgreSQL 16 (testowy). Wszystkie kroki: kod wyjścia 0.

| Kontrola                                                                         | Wynik                                                                                                                                              |
| -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm lint`, `pnpm format:check`, `pnpm typecheck`                               | **VERIFIED**                                                                                                                                       |
| `pnpm test` — testy jednostkowe                                                  | **VERIFIED** — 22 pliki, 203/203                                                                                                                   |
| `pnpm db:check`, `pnpm db:migrate` ×2, `pnpm test:db`                            | **VERIFIED** — 29/29                                                                                                                               |
| `pnpm build` + brak sekretów w plikach przeglądarki                              | **VERIFIED**                                                                                                                                       |
| `pnpm test:e2e` (w tym 6 testów edytora na prawdziwym serwerze i bazie testowej) | **VERIFIED** — 41/41, żaden pominięty                                                                                                              |
| Dostępność edytora (axe, WCAG 2.1 AA)                                            | **VERIFIED** — 0 poważnych problemów                                                                                                               |
| Zrzut ekranu edytora                                                             | **VERIFIED** — obejrzany (gałąź `ci-screenshots`)                                                                                                  |
| Pobieranie danych z prawdziwych YouTube / SoundCloud / Mixcloud                  | **NOT VERIFIED** — testy używają odpowiedzi w formacie API platform, bez łączenia z internetem; pierwsze prawdziwe importy sprawdzimy po wdrożeniu |
| YouTube Data API (z kluczem) na prawdziwym kluczu                                | **NOT VERIFIED** — brak klucza                                                                                                                     |
| Działanie na SEOHOST                                                             | **NOT VERIFIED** — wdrożenie wymaga osobnej zgody                                                                                                  |

## Ochrona SSRF (przetestowana)

Każde zapytanie do platformy przechodzi przez `safeFetch` (`src/server/import/`):

| Zabezpieczenie                                                         | Testy                                                                                                                                                                         |
| ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tylko `https`, domyślny port, bez loginu/hasła w adresie               | `file:`, `gopher:`, `ftp:`, `http:`, `:8443`, `user:pass@` → zablokowane                                                                                                      |
| Lista dozwolonych hostów na adapter (dokładne dopasowanie)             | `api.mixcloud.com.evil.example`, `localhost`, adresy IP jako host → zablokowane                                                                                               |
| Adresy prywatne i zastrzeżone blokowane **w chwili łączenia** (po DNS) | 127/8, 10/8, 172.16/12, 192.168/16, 169.254.169.254 (metadane chmury), 100.64/10, IPv6 `::1`, `fc00::/7`, `fe80::/10`, IPv4 zapisane w IPv6 (`::ffff:127.0.0.1`), NAT64, 6to4 |
| DNS rebinding                                                          | odpowiedź DNS z choćby jednym prywatnym adresem → odmowa połączenia                                                                                                           |
| Przekierowania sprawdzane od nowa na każdym kroku, maks. 3             | przekierowanie do metadanych chmury, `127.0.0.1`, `http:`, `file:`, obcego hosta → zablokowane i **nie wysłane**                                                              |
| Limit czasu 8 s i rozmiaru odpowiedzi 1 MB, walidacja JSON (Zod)       | zła odpowiedź → informacja dla edytora, bez awarii                                                                                                                            |

Adres wklejony przez użytkownika nigdy nie jest pobierany bezpośrednio — adaptery same budują adresy API platform.

## Co zostało zbudowane

- **Adaptery** (`src/server/import/adapters/`):
  - YouTube — oEmbed (tytuł, kanał, miniaturka) albo YouTube Data API z kluczem (też opis, czas trwania, data);
  - SoundCloud — oEmbed (tytuł, opis, miniaturka), stałe id utworu, żeby różne formy linku nie tworzyły duplikatów; playlisty odrzucane;
  - Mixcloud — publiczne API (tytuł, opis, czas, data) i **tracklista udostępniona przez platformę**, jeśli istnieje.
- **Parser tracklisty z opisów**: `00:00 Artist - Title (Extended Mix)`, `[04:35] …`, `1:02:03 - ID - ID`, `12. Artist — Title`,
  `Artist - Title [1:10:00]`. Pomija linki, rozdziały bez „wykonawca – tytuł” i pojedyncze dopasowania (np. „Tickets - …”).
  Oddziela wersję tylko dla nazw typu Mix / Remix / Edit / Dub / VIP…
- **Edytor** (`/admin/sets/new`, `/admin/sets/[id]`): publiczna nazwa, wykonawcy (przecinek albo „b2b”), data tylko potwierdzona,
  tracklista — dodawanie, usuwanie, edycja (artysta, tytuł, wersja, czas), przesuwanie w górę/dół, sortowanie po czasie,
  oznaczanie jako ID, podgląd linii źródłowej. Walidacja w przeglądarce i ponownie na serwerze.
- **Zapis** (`src/server/sets/set-service.ts`): szkic w jednej transakcji, blokada ponownego dodania tego samego uploadu
  (przekierowanie do istniejącego seta), unikalne adresy (`nazwa`, `nazwa-2`…).
- **Wykonawcy przez rejestr encji z etapu 03**: identyczna nazwa → podpięcie istniejącego artysty;
  podobna → nowy artysta w szkicu + pozycja w kolejce do sprawdzenia; nic nie jest scalane automatycznie.
- **Publikacja**: wymaga wykonawcy i źródła; set staje się publiczny, ale **nie jest indeksowany** (decyzja o indeksowaniu w etapie 05),
  propozycje pozostają propozycjami. Można wrócić do szkicu.
- **Ochrona panelu**: `src/proxy.ts` (HTTP Basic, porównanie w stałym czasie) + ponowne sprawdzenie w każdej stronie i akcji;
  nagłówki `noindex` i `no-store`; `/admin` w `robots.txt` jako niedozwolone.

Publicznej strony seta jeszcze nie ma — powstanie w etapie 05.

## Nowe zmienne środowiskowe

| Zmienna                            | Opis                                                         |
| ---------------------------------- | ------------------------------------------------------------ |
| `ADMIN_USERNAME`, `ADMIN_PASSWORD` | dostęp do edytora; puste = edytor wyłączony                  |
| `YOUTUBE_API_KEY`                  | opcjonalny klucz YouTube Data API                            |
| `SET_IMPORT_FETCH_ENABLED`         | `false` wyłącza pobieranie danych z platform (np. w testach) |

`DATABASE_URL` przyjmuje teraz wyłącznie PostgreSQL.

## Ryzyka

- Format odpowiedzi platform może się zmienić — wtedy edytor pokaże komunikat i pozwoli uzupełnić set ręcznie (sprawdzone w testach).
- Mixcloud nie zawsze udostępnia tracklistę w API; SoundCloud nie podaje czasu trwania w oEmbed.
- Logowanie hasłem HTTP Basic jest tymczasowe — wymaga HTTPS na produkcji (SEOHOST ma Let's Encrypt).
- Duplikaty SoundCloud są wykrywane po id utworu tylko przy włączonym pobieraniu; przy ręcznym trybie — po adresie.

## Rekomendacja

Etap 04 spełnia kryteria akceptacji: import obsługuje trzy platformy, dane można poprawić ręcznie,
propozycje nie są automatycznie potwierdzane, ochrona SSRF jest przetestowana. Rekomenduję akceptację.

## Uzupełnienie: pełne tracklisty z wklejonego tekstu i komentarzy (po uwagach właściciela)

Zgłoszenie: tracklista musi się ładować w całości (np. `02. DJ Isaac - I want You | [00:20](https://www.youtube.com/watch?v=…&t=20s)`),
a skrypt ma szukać tracklisty także w komentarzach.

- **Nowy parser** (`src/features/set-editor/tracklist-parser.ts`, wspólny dla serwera i przeglądarki) rozpoznaje m.in.:
  numerację `01.`, `1)`, `#12`; separator `|`; linki markdown z czasem `[00:20](…)`; zwykłe linki (usuwane);
  czasy na początku i końcu linii; punktory; wiersze bez wykonawcy (`01. Intro | 00:00`); wersje w nawiasach
  (`(Devin Wild Remix)`); nazwy z łącznikami (`D-Block & S-te-Fan`). Przykład właściciela: **8/8 linii z czasami** (przed zmianą: 0).
  Zdania z komentarzy typu „Great set, 45:10 was insane” są pomijane.
- **Edytor: „Paste a tracklist”** — wklejenie całego bloku tworzy wszystkie wiersze naraz (zastąp albo dopisz na końcu),
  z informacją, ile linii pominięto.
- **Komentarze**: YouTube (YouTube Data API — **wymaga klucza**), Mixcloud (publiczne API, bez klucza). SoundCloud nie
  udostępnia komentarzy bez klucza aplikacji — pominięty. Z platformy, opisu i komentarzy wybierana jest **najpełniejsza**
  tracklista (komentarz musi mieć min. 3 utwory; komentarz autora nagrania ma pierwszeństwo). Edytor pokazuje,
  że lista pochodzi z komentarza i kto go napisał. Nadal są to wyłącznie propozycje.
- Wiersz bez wykonawcy (np. „Intro”) jest dozwolony; tytuł jest wymagany, chyba że wiersz to ID.

| Kontrola (przebieg `45463860779`, commit `28ecddc`) | Wynik                                                                                                      |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Testy jednostkowe                                   | **VERIFIED** — 212/212 (m.in. format właściciela, komentarze YouTube i Mixcloud, wybór najlepszego źródła) |
| Testy bazy                                          | **VERIFIED** — 29/29                                                                                       |
| E2E (w tym wklejenie tracklisty w edytorze)         | **VERIFIED** — 42/42                                                                                       |
| Pierwsze uruchomienie                               | **FAILED** — błąd typów (brakujące pole w jednej odpowiedzi), poprawione w następnym commicie              |
| Komentarze z prawdziwego YouTube                    | **NOT VERIFIED** — brak klucza YouTube Data API                                                            |
