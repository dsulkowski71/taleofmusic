# Architektura TALEOFMUSIC.COM

## Zasady

1. **Warstwy.** Strony i komponenty (`src/app`, `src/components`) tylko wyświetlają dane.
   Logika biznesowa trafia do `src/services` i `src/features/<moduł>/services`, dostęp do danych
   do repozytoriów w modułach. Dzięki temu logikę testujemy bez przeglądarki i bez serwera.
2. **Walidacja na granicach.** Wszystko, co przychodzi z zewnątrz (zmienne środowiskowe, formularze,
   parametry URL, odpowiedzi API, zgłoszenia użytkowników), przechodzi przez schematy Zod.
3. **Błędy.** Oczekiwane porażki (nie znaleziono, błędne dane) zwracamy jako `Result`
   (`src/types/result.ts`). Wyjątki to `AppError` z kodem i statusem HTTP (`src/lib/errors.ts`).
   Nieznane błędy są zamieniane na ogólny komunikat — szczegóły nie wyciekają do użytkownika.
   Strony mają granice błędów `error.tsx`, `global-error.tsx` i `not-found.tsx`.
4. **Bezpieczeństwo.** Sekrety tylko po stronie serwera (`src/config/env.server.ts` z `server-only`).
   Baza danych jest dostępna wyłącznie z serwera aplikacji (`DATABASE_URL`) — przeglądarka
   nigdy nie łączy się z bazą bezpośrednio; wszystkie zapytania przechodzą przez serwer Next.js. Nagłówki bezpieczeństwa w `next.config.ts`.
   Pełna polityka CSP zostanie dodana, gdy będą znane zewnętrzne skrypty (analityka, reklamy, embedy).
5. **SEO.** Metadane strony buduje `buildMetadata()` (`src/lib/seo/metadata.ts`):
   tytuł, opis, canonical, Open Graph. **Nazwa marki nigdy nie trafia do tytułów SEO.**
   `robots.ts` i `sitemap.ts` są generowane przez Next.js.
6. **Bez zależności od Vercel.** Brak funkcji Edge, brak Vercel KV/Blob, brak Redisa.
   Cache Next.js działa w pamięci i na dysku pojedynczego serwera Node.js.

## Moduły (planowane, jeszcze niezaimplementowane)

Każdy moduł powstanie jako `src/features/<nazwa>/` o tej samej strukturze:

```
src/features/dj-sets/
  components/     komponenty UI modułu
  schemas.ts      schematy Zod (formularze, dane z bazy)
  types.ts        typy domenowe
  repository.ts   zapytania do bazy (tylko serwer)
  services.ts     logika biznesowa (testowalna)
  *.test.ts       testy
```

Trasy w `src/app` tylko składają moduły w strony.

| Moduł       | Katalog                | Opis                                                           |
| ----------- | ---------------------- | -------------------------------------------------------------- |
| DJ Sets     | `features/dj-sets`     | sety DJ-skie (nagrania, wydarzenie, data)                      |
| Tracklists  | `features/tracklists`  | tracklisty setów z czasami                                     |
| Tracks      | `features/tracks`      | utwory, wytwórnie, gdzie grane                                 |
| Artists     | `features/artists`     | profile artystów                                               |
| Festivals   | `features/festivals`   | festiwale i ich edycje                                         |
| Events      | `features/events`      | wydarzenia klubowe i koncerty                                  |
| Mashups     | `features/mashups`     | mashupy i edity                                                |
| ID Hunter   | `features/id-hunter`   | identyfikacja nieznanych utworów („ID – ID”) przez społeczność |
| Users       | `features/users`       | konta, profile, uprawnienia (własne logowanie na serwerze)     |
| Search      | `features/search`      | wyszukiwarka (pełnotekstowa w bazie na serwerze)               |
| Submissions | `features/submissions` | zgłoszenia treści od użytkowników z moderacją                  |

## Co już działa

- `GET /api/health` — stan aplikacji (wersja, czas działania, czy baza jest skonfigurowana).
  Do monitoringu i sprawdzania wdrożeń. Nie zwraca żadnych sekretów.
- Interfejs (etap 02): nawigacja, strona główna z polem wyszukiwania i dodawania seta z linku,
  strony sekcji z pustymi stanami, `/search`, `/sets/new`, 404, obsługa błędów, robots.txt, sitemap.xml.
- Import i edytor (etap 04): `/admin` (login i hasło), import z YouTube / SoundCloud / Mixcloud z ochroną SSRF,
  propozycje tracklisty, ręczna korekta, szkic i publikacja.
- Walidowane zmienne środowiskowe, wspólne schematy Zod.
  Baza danych nie jest jeszcze podłączona — `/api/health` pokazuje `"database": "not_configured"`.

## Decyzje dotyczące wersji

- **ESLint 9, nie 10.** Wtyczki dołączone do `eslint-config-next` (react, jsx-a11y, import) oficjalnie
  wspierają tylko ESLint ≤ 9. Przejdziemy na ESLint 10, gdy Next.js zaktualizuje te zależności.
- **TypeScript 5.9, nie 7.** TypeScript 7 (nowy kompilator) nie jest jeszcze wspierany przez
  `typescript-eslint` i Next.js w stabilnej wersji.
- **Baza danych na serwerze SEOHOST zamiast Supabase** (decyzja właściciela).
  Konsekwencje: logowanie użytkowników, przechowywanie plików (np. zdjęć) i kopie zapasowe
  realizujemy sami na serwerze; nie ma zewnętrznej usługi ani dodatkowych kosztów,
  a dane są w Polsce, na tym samym serwerze co aplikacja.
  Rekomendacja: **PostgreSQL** (lepsze wyszukiwanie pełnotekstowe i typy JSON), MySQL jako zapas.
  Wybrany: **PostgreSQL** + Drizzle ORM (etap 03) — szczegóły w `docs/BAZA-DANYCH.md`.
- **pnpm 10.** Ustawienia (`onlyBuiltDependencies`) są w `pnpm-workspace.yaml`.
