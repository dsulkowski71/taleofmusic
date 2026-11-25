# ETAP 12C2 — wdrożenie na SEOHOST (raport)

Data: 2026-11-25. Portal działa pod https://taleofmusic.com, na razie **ukryty przed wyszukiwarkami**
(`SITE_INDEXABLE=false`).

## Co zostało ustawione

| Element   | Stan                                                                                                                                                                                                             |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Baza      | PostgreSQL w Supabase (eu-west-1), bo SEOHOST ma tylko MySQL. Połączenie szyfrowane i weryfikowane certyfikatem. Data API Supabase bez dostępu do tabel (0 uprawnień `anon`/`authenticated`, sprawdzone SQL-em). |
| Migracje  | 9 migracji (0000–0008) zastosowane przez właściciela w `/admin/system`: 32 tabele.                                                                                                                               |
| Aplikacja | DirectAdmin → Node.js 22, katalog `taleofmusic`, start `launcher.js`. Stare zmienne po próbie z Supabase Auth usunięte.                                                                                          |
| Wdrożenia | Automatycznie po zielonym CI: jedna paczka (~15 MB) przez FTPS na konto `deploy` (tylko folder aplikacji), restart przez `tmp/restart.txt`. Czas ~1–2 min.                                                       |
| Sekrety   | Wpisane przez właściciela: `DATABASE_URL`, `ADMIN_PASSWORD` (DirectAdmin), `SEOHOST_FTP_PASSWORD` (GitHub).                                                                                                      |

## Testy na żywo

| Kontrola                                                                                                                                                                                                                    | Wynik                                                  |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| `/api/health?check=db` → `databaseConnection: ok`                                                                                                                                                                           | VERIFIED                                               |
| Strony publiczne (`/`, `/sets`, `/artists`, `/tracks`, `/festivals`, `/events`, `/charts`, `/id-hunter`, `/search`, `/sign-in`, `/sign-up`, `/report`, `/sets/new`, `/privacy`, `/terms`, `/sitemap.xml`) — 200, bez błędów | VERIFIED                                               |
| `/admin` bez logowania → 401; nieistniejąca strona → 404                                                                                                                                                                    | VERIFIED                                               |
| Wszystkie strony `noindex`, `robots.txt` = `Disallow: /`                                                                                                                                                                    | VERIFIED                                               |
| Panel `/admin/system` po zalogowaniu (właściciel)                                                                                                                                                                           | VERIFIED                                               |
| Wysyłka maili SMTP                                                                                                                                                                                                          | NOT VERIFIED — brak `SMTP_PASSWORD`                    |
| Import z YouTube API                                                                                                                                                                                                        | NOT VERIFIED — brak `YOUTUBE_API_KEY`                  |
| Codzienne zadanie porządkowe                                                                                                                                                                                                | NOT VERIFIED — brak `MAINTENANCE_TOKEN` i harmonogramu |

## Poprawki w trakcie

- SSH z GitHuba zablokowany przez SEOHOST → wdrożenie przez FTPS.
- `Cannot find module 'pg-types'`: dowiązania pnpm gubiły się w paczce → płaski `node_modules`
  (`nodeLinker: hoisted`).
- Wgrywanie tysięcy plików przez FTP trwało >20 min → jedna paczka i `launcher.js`.
- Strony prawne miały `index` mimo blokady → renderowane na żądanie.

## Do zrobienia

1. Dopisać w DirectAdmin `SMTP_PASSWORD`, `YOUTUBE_API_KEY`, `MAINTENANCE_TOKEN` (właściciel).
2. Harmonogram dla `/api/maintenance` (po ustawieniu tokenu).
3. Dane operatora na stronach prawnych, potem `SITE_INDEXABLE=true`.
4. Porządki na serwerze: stare pliki z poprzedniej próby w folderze `taleofmusic`
   (`src/`, `node_modules/`, `app/`, `app.old/`, `seohost-start.js`…) oraz nieużywany klucz SSH
   `taleofmusic-deploy`.
