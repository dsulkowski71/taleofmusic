# Wdrożenie na SEOHOST (DirectAdmin + Node.js)

## Wybrany model

```
GitHub (kod) ──► GitHub Actions (Linux): instalacja, lint, testy, build
                        │
                        ▼  paczka .next/standalone
              SEOHOST: aplikacja Node.js w DirectAdmin, plik startowy server.js
```

- `next.config.ts` ma `output: "standalone"`. Build tworzy w `.next/standalone` samodzielny serwer
  (`server.js`) razem z potrzebnymi pakietami. Skrypt `scripts/prepare-standalone.mjs` dokopiowuje
  `.next/static` i `public`.
- Na serwer trafia **tylko gotowa paczka** — bez kodu źródłowego, bez `pnpm install`, bez builda na serwerze.
- To ten sam model, w jakim działa już szlakomania.pl (gotowy build Next.js na SEOHOST).

## Ograniczenia hostingu współdzielonego i jak je obchodzimy

| Ograniczenie                                                                                                                | Rozwiązanie                                                                                                                                                      |
| --------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mało RAM/CPU na koncie — build Next.js może zostać przerwany                                                                | build w GitHub Actions, na serwer tylko wynik                                                                                                                    |
| Panel instaluje tylko zależności produkcyjne                                                                                | paczka standalone ma własne `node_modules`, instalacja na serwerze niepotrzebna                                                                                  |
| Serwer działa na Linuksie                                                                                                   | build też na Linuksie (GitHub Actions) — pakiety natywne (np. `sharp` do obrazów) muszą pasować do systemu                                                       |
| Aplikacja jest uruchamiana przez menedżer procesów panelu (Passenger), nie przez `next start`                               | plik startowy `server.js` ze standalone nasłuchuje na porcie z `PORT` — tak tego oczekuje panel                                                                  |
| CloudLinux tworzy własny link `node_modules` w katalogu aplikacji                                                           | może kolidować z `node_modules` paczki standalone — do sprawdzenia przy pierwszym wdrożeniu; obejście: osobny katalog aplikacji i odpowiednie ustawienie ścieżki |
| Część nowszych instalacji DirectAdmin uruchamia Node.js przez Nginx Unit, który nie jest w pełni zgodny z Next.js (SSR/API) | sprawdzimy w panelu SEOHOST, którego mechanizmu używa konto; szlakomania.pl działa, więc konto prawdopodobnie jest OK                                            |
| Brak crona na poziomie aplikacji, brak Redisa, jeden proces                                                                 | zadania cykliczne → cron w DirectAdmin lub GitHub Actions (schedule); cache w pamięci/dysku                                                                      |
| Restart aplikacji po wdrożeniu                                                                                              | „Restart” w panelu albo plik `tmp/restart.txt` (Passenger)                                                                                                       |
| Optymalizacja obrazów (`next/image`) zużywa CPU                                                                             | ograniczymy rozmiary/formaty; w razie problemów `images.unoptimized` lub CDN                                                                                     |

Żadne z tych ograniczeń nie blokuje projektu — wszystkie funkcje Next.js używane w projekcie
działają na zwykłym serwerze Node.js.

## Jak to działa teraz (stan po wdrożeniu 25.11.2026)

- **Baza:** PostgreSQL w Supabase (projekt „taleofmusic”, eu-west-1), bo hosting SEOHOST ma tylko
  MySQL. Połączenie przez Session pooler (IPv4), szyfrowane i weryfikowane certyfikatem Supabase
  (`DATABASE_SSL_ROOT_CERT=certs/supabase-ca.crt`, plik dokładany do paczki przy wdrożeniu).
  Data API Supabase nie ma dostępu do tabel (uprawnienia `anon`/`authenticated` odebrane).
- **Aplikacja:** DirectAdmin → Setup Node.js App → taleofmusic.com, katalog `/home/srv83988/taleofmusic`,
  Node.js 22, plik startowy `launcher.js`.
- **Wdrożenie:** po zielonym CI na `main` workflow „Deploy to SEOHOST” wysyła **jedną paczkę**
  `releases/<czas>.tar.gz` przez FTPS (konto `deploy@taleofmusic.com`, tylko folder aplikacji;
  hasło w sekrecie GitHub `SEOHOST_FTP_PASSWORD`) i dotyka `tmp/restart.txt`. Przy restarcie
  `launcher.js` rozpakowuje najnowszą paczkę i ją uruchamia; trzyma dwie ostatnie wersje.
  SSH z GitHuba nie działa (SEOHOST wpuszcza SSH tylko z Polski).
- **Migracje bazy:** nigdy automatycznie. Admin w `/admin/system` widzi oczekujące migracje
  i stosuje je przyciskiem (wpis w dzienniku).
- **Sprawdzenie:** `https://taleofmusic.com/api/health?check=db` → `"databaseConnection":"ok"`.
- **Przed otwarciem dla Google:** `SITE_INDEXABLE=false` (robots.txt blokuje wszystko, strony mają
  noindex). Po uzupełnieniu danych operatora zmienić na `true` w ustawieniach aplikacji.

## Kroki przed pierwszym wdrożeniem (historyczne)

1. Domena taleofmusic.com podpięta do konta SEOHOST, SSL (Let's Encrypt) włączony.
2. W DirectAdmin: „Setup Node.js App” → nowa aplikacja: wersja Node.js (najnowsza dostępna),
   tryb Production, katalog aplikacji, plik startowy `server.js`, adres taleofmusic.com.
3. Zmienne środowiskowe w panelu: `NEXT_PUBLIC_SITE_URL=https://taleofmusic.com`, `DATABASE_URL` (PostgreSQL), `ADMIN_USERNAME` i `ADMIN_PASSWORD` (dostęp do edytora, hasło min. 16 znaków),
   opcjonalnie `YOUTUBE_API_KEY` — wszystko tylko po stronie serwera.
   Uwaga: zmienne `NEXT_PUBLIC_*` są wkompilowywane w build — muszą być też ustawione w GitHub Actions.
4. Dane dostępowe FTP/SFTP (lub SSH) zapisane jako sekrety w GitHub → workflow wdrożeniowy
   wysyła paczkę i restartuje aplikację.
5. Baza danych w DirectAdmin (PostgreSQL, ewentualnie MySQL): użytkownik z silnym hasłem, połączenie tylko z `localhost`,
   adres w `DATABASE_URL`, migracje schematu, automatyczne kopie zapasowe.
6. Po wdrożeniu: `https://taleofmusic.com/api/health` musi zwrócić `"status": "ok"`.
