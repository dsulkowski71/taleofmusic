# ETAP 08 — globalne wyszukiwanie i auto-uzupełnianie seta (raport)

Data: 2026-11-25 · Ostatni zielony przebieg CI: `45582071400`.

## Wyszukiwarka

**Zakres:** sety, artyści, utwory, festiwale, wydarzenia i venue — tylko rekordy publiczne
i kanoniczne. Szkice i scalone duplikaty nigdy nie trafiają do wyników; każdy wynik prowadzi do
kanonicznej strony.

**Dopasowanie:**

- normalizacja jak w nazwach w bazie: wielkość liter, znaki diakrytyczne, interpunkcja
  („amelie lens” znajdzie „Amélie Lens”, „gdansk” — „Gdańsk”);
- aliasy artystów, festiwali, wydarzeń i venue (także nazwy po scaleniu duplikatów);
- kontekst: set znajduje się po wykonawcy, festiwalu, roku i wydarzeniu; utwór po wykonawcy
  i wersji; wydarzenie po venue; venue po mieście;
- ranking: dokładna nazwa → początek nazwy / dokładny alias → początek słowa → zawiera.

**Strona `/search`:** zakładka „All” z wynikami pogrupowanymi według typu (po 5 + łączna liczba),
zakładki typów z paginacją (20 na stronę), dla setów sortowanie (trafność, najnowsze,
najstarsze) i filtry (rok, festiwal/wydarzenie). Działa także bez JavaScriptu. Stany: pusta
wyszukiwarka, za krótkie zapytanie, brak wyników (z „Add a DJ set”), błąd, „za dużo wyszukiwań”.
Strona jest noindex.

**Podpowiedzi przy wpisywaniu:** debounce 250 ms, anulowanie starszych zapytań, po 3 wyniki na
typ, obsługa klawiatury (strzałki, Enter, Esc) zgodnie z wzorcem ARIA combobox, stany ładowania
i błędu.

**Niezweryfikowane dane:** karty setów pokazują „5 tracks, not verified yet” albo liczbę
zweryfikowanych; utwory w wynikach to wyłącznie utwory zweryfikowane przez redakcję.

**Ochrona przed kosztownymi zapytaniami:** min. 2 znaki, maks. 100 znaków i 6 słów, LIMIT
w każdym zapytaniu, liczenie wyników do 1000, maks. 25 stron, `statement_timeout` 3 s, limit
60 wyszukiwań na minutę na klienta (strona i API), API `/api/search` z `no-store` i `noindex`.
Parametry z adresu są walidowane; nieprawidłowe wracają do wartości domyślnych.

**Dodatkowo:** strony venue `/venues/[slug]` (publiczne od 1 seta, indeksowane od 2), żeby wyniki
venue prowadziły do kanonicznej strony; strona seta linkuje do venue; venue w sitemapie.

## Auto-uzupełnianie nowego seta (Twoja prośba)

W polu „Link to the set” można wkleić sam link albo cały opis z linkiem. Formularz sam wypełnia:
wykonawców (także b2b), nazwę publiczną w formacie „Wykonawca – Wydarzenie”, festiwal lub
wydarzenie, rok, weekend, scenę, venue i miasto, datę (tylko pełną datę z tytułu lub opisu,
nigdy datę wrzucenia filmu) oraz tracklistę (wklejona ma pierwszeństwo przed tą z platformy).
Festiwale rozpoznaje po nazwach już w katalogu, po liście znanych festiwali i po słowie
„festival/fest”. Nad formularzem widać listę „Filled in automatically — check before saving”.
Zapis i publikacja zostają jednym kliknięciem redaktora — to ostatnia kontrola przed stroną
publiczną.

## Testy (GitHub Actions)

| Obszar                                                                                                                                                                                        | Wynik                                      |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| Lint, formatowanie, typecheck                                                                                                                                                                 | VERIFIED                                   |
| Testy jednostkowe — 292 (parsowanie zapytań i parametrów, limiter, podpowiedzi z debounce/klawiaturą/błędem, wykrywanie danych z tytułów i opisów, auto-uzupełnianie)                         | VERIFIED                                   |
| Migracje (2× na pustej bazie)                                                                                                                                                                 | VERIFIED                                   |
| Testy na PostgreSQL — 66 (wszystkie typy, diakrytyki, brak szkiców, etykiety niezweryfikowanych tracklist, aliasy i scalone duplikaty, venue po mieście, paginacja 20+2, filtry i sortowanie) | VERIFIED                                   |
| Build + brak sekretów w plikach przeglądarki                                                                                                                                                  | VERIFIED                                   |
| E2E — 74 (podpowiedzi → strona kanoniczna, grupy wyników + axe, filtry bez JS, stany pustych/krótkich wyszukiwań, limity API, wklejenie opisu z linkiem → wypełniony formularz → zapis)       | VERIFIED                                   |
| Zrzuty (wyniki, podpowiedzi, auto-uzupełnianie) — obejrzane                                                                                                                                   | VERIFIED                                   |
| Serwer SEOHOST                                                                                                                                                                                | NOT VERIFIED (wdrożenie po Twojej zgodzie) |

## Ograniczenia

- Wyszukiwanie używa `LIKE` bez indeksu trigramowego (nie wiadomo, czy SEOHOST pozwala na
  rozszerzenie `pg_trgm`); przy obecnej skali wystarcza, limity chronią bazę. Sprawdzę przy wdrożeniu.
- Limiter działa w pamięci jednego procesu Node.
- Auto-uzupełnianie działa na typowych tytułach („X @ Y 2025”, „X | Festiwal 2025 | Scena”);
  nietypowe tytuły zostawiają pola puste zamiast zgadywać.
- Usunąłem ekran ładowania wyników wyszukiwania — przez streaming blokował wyniki bez JS;
  zamiast tego przycisk pokazuje ładowanie.
