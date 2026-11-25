# Baza danych — model i zasady

PostgreSQL na serwerze SEOHOST (bez Supabase). Schemat opisany w TypeScripcie (Drizzle ORM) w `src/server/db/schema/`,
migracje SQL w `drizzle/` (generowane przez `pnpm db:generate`, nigdy edytowane ręcznie bez potrzeby).

## Najważniejsze zasady

1. **Rejestr encji.** Każdy artysta, utwór, festiwal, edycja, wydarzenie, venue i DJ-set ma jeden wiersz w `entities`.
   Tabela domenowa (np. `artists`) używa tego samego `id`, a baza sprawdza, że rodzaj się zgadza
   (artysta nie może „podpiąć się” pod encję utworu).
2. **Bez automatycznego scalania.** Rozpoznawanie encji (`src/server/entities/resolution.ts`) daje jedną z trzech decyzji:
   - `link` — dokładnie jedna istniejąca encja ma identyczną nazwę lub alias (po normalizacji) → można podpiąć;
   - `review` — kilka identycznych albo tylko podobnych → para trafia do `match_candidates` (status `pending`) dla człowieka;
   - `new` — nic podobnego → nowa encja.
     Scalenie robi wyłącznie `mergeEntities()` z wpisanym powodem; zapisuje się w `entity_merges`,
     a duplikat zostaje w bazie i wskazuje rekord docelowy (`merged_into_id`) — przydatne do przekierowań 301.
3. **Istnienie ≠ widoczność ≠ indeksowanie.**
   - wiersz istnieje → rekord jest w bazie;
   - `visibility`: `draft` / `published` / `unlisted` / `removed` → czy strona jest publiczna;
   - `indexable` → czy Google może ją indeksować. Baza **nie pozwala** indeksować rekordu, który nie jest opublikowany.
4. **Jedno wykonanie = jeden set.** `dj_sets` to jedno wykonanie; to samo nagranie z YouTube, SoundCloud i Mixcloud
   to kilka wierszy `set_sources` tego samego seta. Jedno nagranie z platformy (platforma + jej id) może należeć
   tylko do jednego seta. Różne wykonania o tej samej nazwie to osobne sety.
5. **Nic nie jest zgadywane.** Daty, kraje, venue, sceny, wydarzenia są opcjonalne (NULL) do czasu potwierdzenia.
   Tytuły z platform są w `set_sources.original_title`; publiczna nazwa to `dj_sets.display_title`.
6. **Tracklista.** Wpis trzyma tekst tak, jak został zapisany (`raw_artist`, `raw_title`, `raw_version`) oraz status:
   `identified` (wymaga powiązanego utworu), `proposed`, `unidentified` (ID).
   `officially_confirmed` można ustawić tylko dla wpisu zidentyfikowanego — głosy społeczności go nie ustawiają.
7. **Stare adresy.** `slug_redirects` przechowuje stare slugi → przekierowanie 301 na aktualną stronę.

## Tabele

| Tabela                                               | Opis                                                                         |
| ---------------------------------------------------- | ---------------------------------------------------------------------------- |
| `entities`                                           | rejestr wszystkich encji (rodzaj, ewentualne `merged_into_id`)               |
| `aliases`                                            | inne nazwy encji (pisownia, dawne nazwy, skróty, tytuły ze źródeł)           |
| `match_candidates`                                   | możliwe duplikaty do decyzji (`pending` / `accepted` / `rejected`)           |
| `entity_merges`                                      | dziennik scaleń z powodem                                                    |
| `slug_redirects`                                     | stare slugi do przekierowań 301                                              |
| `artists`, `venues`, `festivals`, `events`, `tracks` | rekordy katalogu                                                             |
| `festival_editions`                                  | edycje festiwalu (rok + własny slug, np. dwa weekendy w jednym roku)         |
| `stages`                                             | sceny — należą do edycji festiwalu albo do wydarzenia (dokładnie jednego)    |
| `track_artists`                                      | twórcy utworu (main / featured / remixer)                                    |
| `dj_sets`                                            | wykonania DJ-skie                                                            |
| `dj_set_artists`                                     | kto grał (performer / b2b / guest)                                           |
| `set_sources`                                        | gdzie posłuchać (YouTube / SoundCloud / Mixcloud), oryginalne tytuły i opisy |
| `tracklist_entries`                                  | pozycje tracklisty z czasem startu, sposobem zagrania (`play_style`) i „w/”  |
| `users`, `sessions`, `email_tokens`                  | konta, sesje (tylko hash tokenu), jednorazowe linki e-mail (tylko hash)      |
| `submissions`, `submission_evidence`                 | zgłoszenia społeczności (ID, edycja, brakujący utwór) i dowody               |
| `submission_events`, `submission_votes`              | historia każdej zmiany statusu i głosy (opinie — nic nie zatwierdzają)       |
| `content_reports`                                    | zgłoszenia problemów (prawa autorskie, błędne dane, dane osobowe)            |
| `track_media_links`                                  | linki do utworu w sklepach/serwisach — widoczne dopiero po akceptacji        |
| `set_daily_views`, `view_salts`, `view_seen`         | odtworzenia bez ciasteczek: sumy dzienne; sól i skróty kasowane po 2 dniach  |
| `set_likes`, `track_likes`                           | zapisane (polubione) sety i utwory członków                                  |
| `admin_audit_log`                                    | dziennik decyzji z panelu (kto, co, stan przed i po)                         |

## Kontrola dostępu (zamiast RLS z Supabase)

Przeglądarka nigdy nie łączy się z bazą. Wszystkie zapytania idą przez kod serwera (`src/server/`),
który sprawdza uprawnienia. Jedno hasło do bazy (`DATABASE_URL`) jest tylko w zmiennych serwera —
CI sprawdza, że nie trafia do plików przeglądarki. Role (`user` / `moderator` / `admin`) są czytane
z bazy na podstawie sesji przy każdej stronie i akcji; dane wysłane z przeglądarki nie nadają uprawnień.

## Polecenia

| Polecenie          | Co robi                                                                                  |
| ------------------ | ---------------------------------------------------------------------------------------- |
| `pnpm db:generate` | tworzy nową migrację SQL po zmianie schematu (CI robi to automatycznie i zapisuje wynik) |
| `pnpm db:check`    | sprawdza spójność plików migracji                                                        |
| `pnpm db:migrate`  | stosuje migracje do bazy z `DATABASE_URL` — **na produkcji tylko po osobnej zgodzie**    |
| `pnpm test:db`     | testy na jednorazowej bazie testowej (`TEST_DATABASE_URL`, nazwa musi zawierać „test”)   |

## Wymagania wobec serwera

- PostgreSQL 13 lub nowszy (używamy `gen_random_uuid()`); testy w CI na PostgreSQL 16.
- Bez rozszerzeń (`unaccent`, `pg_trgm` nie są wymagane) — normalizacja nazw jest w kodzie aplikacji,
  bo na hostingu współdzielonym instalacja rozszerzeń może być niedostępna.
- Pula połączeń aplikacji: maks. 5 (limit hostingu współdzielonego).
- Codzienne zadanie (`POST /api/maintenance` z `MAINTENANCE_TOKEN`) usuwa dane YouTube starsze niż
  30 dni oraz sól i skróty odtworzeń z poprzednich dni.
