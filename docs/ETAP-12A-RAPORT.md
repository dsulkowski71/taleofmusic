# ETAP 12A — przegląd integracyjny (raport)

Data: 2026-11-25 · Stan kodu: `main` po etapie 11 (CI `45612848469`, zielone).

Ten etap to tylko analiza. **Nie zmieniłem kodu, migracji ani niczego na produkcji.** Każda luka
poniżej jest oparta na konkretnym pliku lub teście. Priorytety: **P1** — do zrobienia w 12B,
**P2** — warto w 12B, **P3** — później.

## Jak przeglądałem

Przeczytałem kod stron i serwisów, które łączą stronę seta, tracklistę, ID Hunter, zgłoszenia,
historię użytkownika i moderację. Sprawdziłem też warstwę SEO: `lib/seo/metadata.ts`, `sitemap.ts`,
`robots.ts`, JSON-LD oraz strony publiczne z ich `generateMetadata`. Porównałem to z zakresem 12B
i z testami w `e2e/` oraz `*.test.ts`.

## Co działa i zostaje bez zmian

- **Metadane:** każda strona publiczna buduje je przez `buildMetadata`. Jest title bez marki,
  description, canonical, OG, Twitter i robots.
- **Indeksowanie:** szkice, strony cienkie, scalone, prywatne i strony konta mają noindex.
  Sitemap zawiera tylko strony indeksowalne. `robots.txt` blokuje `/api`, `/admin`, `/account`,
  `/moderation` i `/auth`.
- **JSON-LD:**
  - set: MusicPlaylist + BreadcrumbList, tylko gdy set jest opublikowany, i tylko z potwierdzonymi
    utworami;
  - festiwal, edycja, wydarzenie, miejsce: dane wydarzenia + BreadcrumbList;
  - artysta, utwór: MusicGroup / MusicRecording.
  - Serializacja jest zabezpieczona przed XSS (`serializeJsonLd`).
- **Odtwarzacz:** ładuje się dopiero po kliknięciu. YouTube idzie przez youtube-nocookie. Iframe
  jest w piaskownicy (sandbox), a adresy osadzeń są budowane z walidowanych identyfikatorów.
  Miniatury pochodzą tylko z hostów platform (`isAllowedThumbnail`).
- **Zgłoszenia:**
  - trzy rodzaje: poprawka, brakujący utwór, ID;
  - historia zdarzeń, dowody, głosy (nie zmieniają danych), moderacja z akcjami accept, reject,
    needs evidence, under review, duplicate;
  - dane seta zmieniają się dopiero po akceptacji (`moderateSubmission` → `applyEntryChange`);
  - wiersze `officiallyConfirmed` są chronione przed zgłoszeniami.
- **Zgłoszenia naruszeń:** adres strony jest zawężony do naszej domeny (`toSitePath`), więc nie da
  się przemycić obcego ani `javascript:` linku do panelu.

## Luki — przepływy społeczności

| #   | Luka (dowód w kodzie)                                                                                                                                                                                                                                                                                                    | Prio | Ryzyko                     | Pliki                                                                                            |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---- | -------------------------- | ------------------------------------------------------------------------------------------------ |
| S1  | **Zapis seta w edytorze kasuje `officially_confirmed`.** `saveEntries` usuwa i wstawia wiersze od nowa z `officiallyConfirmed: false` (`set-service.ts` ~l.153). Dziś nic nie ustawia tej flagi, więc problem jest uśpiony, ale wybuchnie przy pierwszym potwierdzeniu. Brak też sposobu na ustawienie flagi w edytorze. | P1   | utrata danych              | `server/sets/set-service.ts`, `features/set-editor/*`                                            |
| S2  | **Nie da się wycofać własnego otwartego zgłoszenia.** Brak statusu `withdrawn` i akcji.                                                                                                                                                                                                                                  | P1   | niski                      | `schema/community.ts` (enum), `submissions.ts`, `account/actions.ts`, `account/submissions/[id]` |
| S3  | **Duplikaty „brakującego utworu” są blokowane tylko przy identycznym tekście.** Fingerprint zawiera dokładną sekundę, a zakres ±15 s nie jest sprawdzany.                                                                                                                                                                | P1   | spam w kolejce             | `submissions.ts` (`createSubmission`)                                                            |
| S4  | **Wyjaśnienie (`details`) jest opcjonalne.** Zakres 12B wymaga go dla poprawek i brakujących utworów.                                                                                                                                                                                                                    | P1   | słabe zgłoszenia           | `features/community/schema.ts`                                                                   |
| S5  | **Wiersze tracklisty nie mają linku „Suggest an edit” / „Submit an ID”.** Komentarz w `suggest-form.tsx` zakłada link z tracklisty, ale istnieje tylko link z ID Hunter (`?suggest=`).                                                                                                                                   | P1   | konwersja                  | `features/dj-sets/components/tracklist.tsx`                                                      |
| S6  | **Kolejka moderacji jest jedna dla wszystkiego**, bez filtra rodzaju, wyszukiwania i stron (limit 100). Brak osobnej kolejki „Edits & missing tracks”.                                                                                                                                                                   | P1   | pozycje znikają za limitem | `submissions.ts` (`listModerationQueue`), `moderation/page.tsx`, `admin/moderation`              |
| S7  | Nazwy akcji różnią się od zakresu 12B („Identify an ID”, „Correct a track”, „Add a missing track”, „Report a problem”). Do ujednolicenia: Submit an ID / Suggest an Edit / Missing a track / Report an Error.                                                                                                            | P2   | spójność                   | `suggest-form.tsx`, `sets/[slug]/page.tsx`, `report/page.tsx`, `site-footer.tsx`                 |
| S8  | „Your contributions” i ID Hunter mają limit 100 bez stron.                                                                                                                                                                                                                                                               | P2   | skala                      | `listUserSubmissions`, `listOpenIds`, `account/page.tsx`, `id-hunter/page.tsx`                   |
| S9  | Decyzje moderacji są w `submission_events`, ale nie w dzienniku panelu (`admin_audit_log`). Pulpit nie pokazuje ich wśród ostatnich decyzji.                                                                                                                                                                             | P2   | audyt rozproszony          | `moderation/actions.ts`, `server/admin/audit.ts`                                                 |
| S10 | Otwarte zgłoszenia do seta, który usunięto lub cofnięto do szkicu, zostają w kolejce.                                                                                                                                                                                                                                    | P3   | szum                       | `moderateSubmission`, `removeSetAction`                                                          |

## Luki — SEO

| #   | Luka (dowód w kodzie)                                                                                                                                                        | Prio | Ryzyko           | Pliki                                                            |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- | ---------------- | ---------------------------------------------------------------- |
| E1  | **Description seta pomija festiwal, datę i miejsce**, choć te fakty są w rekordzie (`setDescription` dostaje tylko tytuł, liczbę utworów i platformy).                       | P1   | CTR              | `features/dj-sets/seo.ts`, `sets/[slug]/page.tsx`                |
| E2  | **JSON-LD seta nie ma daty występu ani miejsca/wydarzenia.** Jest tylko `datePublished` dodania do serwisu.                                                                  | P2   | bogatsze wyniki  | `seo.ts` (`buildSetJsonLd`)                                      |
| E3  | **Brak BreadcrumbList w JSON-LD na stronach artysty i utworu**, choć okruszki są widoczne na stronie. Pozostałe strony je mają.                                              | P2   | spójność         | `features/artists/json-ld.ts`, `artists/[slug]`, `tracks/[slug]` |
| E4  | Okruszki strony seta są ręcznie zakodowane i nie używają wspólnego `Breadcrumbs`.                                                                                            | P3   | utrzymanie       | `sets/[slug]/page.tsx`                                           |
| E5  | **Listy publiczne (`/sets`, `/artists`, `/tracks`, `/festivals`, `/events`) pokazują maks. 50 pozycji bez stron.** Starsze strony są osiągalne tylko z sitemap i linków.     | P1   | crawl/odkrywanie | `public-sets.ts`, `catalog/*`, strony list                       |
| E6  | Sitemap to jeden plik. Przy >50 000 adresów łącznie trzeba podzielić na indeks sitemap (`generateSitemaps`). Na start nieistotne.                                            | P3   | skala            | `app/sitemap.ts`                                                 |
| E7  | Brak domyślnego obrazu OG. Strony bez miniatury udostępniają się bez obrazka.                                                                                                | P2   | social           | `app/opengraph-image.tsx` (nowy)                                 |
| E8  | JSON-LD seta jest generowany dla każdego opublikowanego seta (także noindex), a artysty i utworu tylko dla indeksowalnych. Do ujednolicenia; reguła 12B mówi „opublikowane”. | P3   | spójność         | strony j.w.                                                      |

## Luki — odtwarzacz

| #   | Luka                                                                                                                                                                                                                                         | Prio | Pliki                    |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- | ------------------------ |
| O1  | Po kliknięciu „Play” osadzenia mają `autoplay=1` / `auto_play=true`. Kliknięcie jest zgodą użytkownika, ale zakres 12B mówi „bez autoplay”. Do decyzji: zostawić odtwarzanie po kliknięciu czy wymagać drugiego kliknięcia w samym playerze. | P2   | `seo.ts` (`embedUrlFor`) |
| O2  | Brak komunikatu awaryjnego przy załadowanym playerze, np. „Player not loading? Listen on …”. Link „Listen on” jest niżej na stronie.                                                                                                         | P1   | `set-player.tsx`         |

## Dokumentacja i wdrożenie

- `docs/BAZA-DANYCH.md` nie opisuje tabel z etapów 09–11 (`users`, `sessions`, `submissions`…,
  `email_tokens`, `admin_audit_log`) i wciąż wspomina Supabase. Do aktualizacji (P2).
- Limity zapytań działają w pamięci procesu. Na SEOHOST to jeden proces, więc wystarczy, ale
  restart je zeruje. Zapisane do 12C1 jako ryzyko, nie luka.

## Plan etapu 12B (małe zmiany, w tej kolejności)

1. **S1:** `saveEntries` przenosi `officiallyConfirmed` z dotychczasowego wiersza o tym samym
   utworze/pozycji. Edytor dostaje przełącznik „Confirmed by the artist or label” (tylko dla
   zidentyfikowanych). Test DB: zapis nie gubi flagi.
2. **S4 + S7:** wymagane wyjaśnienie dla poprawek i brakujących utworów; nazwy akcji Suggest an
   Edit / Submit an ID / Missing a track / Report an Error (ten sam przepływ zgłoszeń).
3. **S3:** blokada brakującego utworu w promieniu ±15 s od otwartego lub przyjętego zgłoszenia
   i od istniejącego wiersza. Test DB na 14 s i 16 s.
4. **S5:** w każdym wierszu tracklisty link „Suggest an edit” (lub „Submit an ID” dla wierszy ID)
   prowadzący do formularza z wybranym wierszem.
5. **S2:** status `withdrawn` (migracja enum), akcja „Withdraw” w Your contributions dla otwartych
   zgłoszeń, wpis w historii. Moderacja nie może działać na wycofanych.
6. **S6:** kolejki „IDs” oraz „Edits & missing tracks” z wartościami bieżącymi i proponowanymi,
   filtr rodzaju i statusu, strony. Akcje bez zmian (Accept, Reject, Ask for evidence, Mark under
   review, Mark duplicate).
7. **E1 + E2 + E3:** description i JSON-LD seta z festiwalem, datą i miejscem, jeśli są
   potwierdzone; BreadcrumbList dla artysty i utworu.
8. **O1 + O2 (odtwarzacz):** komunikat awaryjny z linkiem do platformy pod załadowanym playerem;
   decyzja o autoplay po kliknięciu (domyślnie: wyłączę, zgodnie z zakresem).
9. **E5:** strony (`?page=`) na publicznych listach. Kolejne strony dostają noindex,follow
   i canonical do siebie.
10. **S8, S9, E7** (jeśli starczy miejsca): strony w Your contributions i ID Hunter; decyzje
    moderacji w dzienniku panelu; domyślny obraz OG.
11. Migracje (enum `withdrawn`, ewentualnie indeks dla ±15 s) — tylko w repo i CI, **bez produkcji**.
12. Testy: jednostkowe (schematy, description, JSON-LD), DB (S1, S2, S3, kolejki) i E2E (link
    z wiersza, wycofanie, kolejka edycji, komunikat awaryjny). Raport `docs/ETAP-12B-RAPORT.md`.

Poza zakresem 12B: S10, E4, E6, E8, aktualizacja `BAZA-DANYCH.md` (zrobię przy 12C1).

## Testy w tym etapie

| Obszar                                      | Wynik                                 |
| ------------------------------------------- | ------------------------------------- |
| Przegląd kodu stron, serwisów, SEO i testów | VERIFIED (ręcznie, wyniki wyżej)      |
| Zmiany w kodzie / migracjach / produkcji    | brak (zgodnie z zakresem)             |
| Nowe testy automatyczne                     | nie dotyczy — etap bez zmian w kodzie |
