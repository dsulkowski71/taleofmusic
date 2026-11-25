# ETAP 07 — festiwale, edycje, wydarzenia i venue (raport)

Data: 2026-11-25 · Ostatni zielony przebieg CI: `45577430711`.

## Co powstało

**Edytor seta — sekcja „Where it was played”.** Wybór: brak powiązania / festiwal / wydarzenie.

- Festiwal: nazwa, rok edycji, opcjonalnie etykieta (np. „Weekend 2”), scena.
- Wydarzenie: nazwa, scena; datą wydarzenia jest potwierdzona data seta.
- Venue: nazwa, miasto, kod kraju (wszystko opcjonalne).
- Walidacja: rok edycji musi zgadzać się z datą seta; scena tylko przy festiwalu/wydarzeniu;
  miasto/kraj tylko z nazwą venue; kraj = 2 litery.
- Po zapisie edytor pokazuje, ile rekordów powstało i ile czeka w Review.

**Encje powstają dynamicznie, tylko z wpisanych danych.** Niczego nie zgadujemy: daty edycji
festiwalu (od–do), lokalizacje i sceny pozostają puste, dopóki nikt ich nie wpisze.

- Festiwal i edycja to osobne encje; edycję identyfikuje festiwal + rok + etykieta.
- Wydarzenie identyfikuje nazwa + data: ta sama impreza w inny dzień to inne wydarzenie; ta sama
  nazwa, gdy jednej strony brakuje daty → nowe wydarzenie i pozycja w Review.
- Venue identyfikuje nazwa w obrębie miasta; brakujące miasto/kraj istniejącego venue są uzupełniane,
  nigdy nadpisywane; ta sama nazwa w innym mieście to inne miejsce.
- Podobne nazwy festiwali, wydarzeń i venue → osobny rekord + kolejka „Review”. Scalenie tylko
  ręczne: sety, sceny i edycje przechodzą do istniejącego rekordu (ta sama edycja → łączona),
  nazwa staje się aliasem, stary adres przekierowuje (308), decyzja trafia do logu scaleń.

**Strony publiczne:** `/festivals`, `/festivals/[slug]`, `/festivals/[slug]/[year]`
(adres edycji: `2025` albo `2025-weekend-2`), `/events`, `/events/[slug]`.
Strona seta linkuje do edycji/wydarzenia i pokazuje scenę oraz venue. Sety na stronie edycji
i wydarzenia są pogrupowane według scen. Venue nie ma osobnej strony (zgodnie z zakresem: „model venue”).

**Widoczność i indeksowanie:**

- Strona jest publiczna, gdy ma co najmniej 1 opublikowany set; indeksowana od 2 opublikowanych
  setów, z których przynajmniej jeden jest zaindeksowany. Inaczej noindex.
- Zdjęcie seta (powrót do szkicu) od razu przelicza festiwal, edycję i wydarzenie.
- Listy `/festivals` i `/events` są noindex, dopóki nie mają ani jednej strony indeksowanej.
- Sitemap: tylko indeksowane festiwale, edycje i wydarzenia.
- Tytuły bez marki („Tomorrowland 2025 DJ Sets & Tracklists”), canonical, breadcrumbs (także
  w JSON-LD). Dane Festival/MusicEvent tylko z potwierdzoną datą — schema.org jej wymaga, a my jej
  nie wymyślamy.

## Testy (GitHub Actions)

| Obszar                                                                                                                                                                                                                                                                                                                                                       | Wynik                                      |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------ |
| Lint, formatowanie, typecheck                                                                                                                                                                                                                                                                                                                                | VERIFIED                                   |
| Testy jednostkowe — 268 (reguły widoczności, nazwy i adresy edycji, JSON-LD bez daty, walidacja formularza)                                                                                                                                                                                                                                                  | VERIFIED                                   |
| Migracje (2× na pustej bazie)                                                                                                                                                                                                                                                                                                                                | VERIFIED                                   |
| Testy na PostgreSQL — 59 (m.in. edycja tworzona i ponownie użyta, ta sama scena, inny rok/weekend osobno, strona publiczna vs indeksowana, zniknięcie po zdjęciu seta, podobna nazwa → Review → scalenie z przekierowaniem i przeniesieniem setów, wydarzenia po nazwie i dacie, bez daty → Review, venue w obrębie miasta, czyszczenie powiązań w edytorze) | VERIFIED                                   |
| Build + brak sekretów w plikach przeglądarki                                                                                                                                                                                                                                                                                                                 | VERIFIED                                   |
| E2E (m.in. walidacja pól festiwalu, 2 sety → strona edycji indeksowana z grupą „Main Stage”, axe, strona festiwalu i lista, wydarzenie z 1 setem publiczne ale noindex, sitemap)                                                                                                                                                                             | VERIFIED                                   |
| Zrzuty (edytor, strona edycji) — obejrzane                                                                                                                                                                                                                                                                                                                   | VERIFIED                                   |
| Serwer SEOHOST                                                                                                                                                                                                                                                                                                                                               | NOT VERIFIED (wdrożenie po Twojej zgodzie) |

Przy okazji naprawiłem niestabilny test z etapu 06 (sprawdzanie adresu przed zakończeniem nawigacji).

## Ograniczenia

- Daty edycji festiwalu (od–do) i edycję samego festiwalu/wydarzenia (zmiana nazwy, daty) dodamy
  w panelu później — teraz rekordy powstają i łączą się tylko z formularza seta.
- `/events` nie ma jeszcze pozycji w menu głównym (dostępne ze stron setów i wydarzeń).
