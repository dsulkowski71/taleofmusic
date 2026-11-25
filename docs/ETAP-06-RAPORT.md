# ETAP 06 — profile artystów i strony utworów (raport)

Data: 2026-11-25 · Ostatni zielony przebieg CI: `45559716043` (commit `f9b2cfd`).

## Co powstało

**Utwory tylko z wierszy zweryfikowanych.** W edytorze seta przy każdym wierszu jest pole
„Verified track”. Zaznaczyć je można tylko, gdy wiersz ma wykonawcę i tytuł i nie jest „ID”.
Przy zapisie taki wiersz łączy się z utworem w katalogu (istniejącym albo nowym) i dostaje status
„identified”. Pozostałe wiersze zostają propozycjami — import nigdy nie oznacza nic jako zweryfikowane.

**Rozpoznawanie wykonawców utworu.** „A x B”, „A vs B”, „A, B” → osobni wykonawcy; „feat./ft.” →
gość; wersja „C Remix/Edit/VIP…” → remikser. Nigdy nie dzielimy po „&” (Above & Beyond to jeden
artysta). Ten sam tytuł, wersja i wykonawcy → ten sam utwór (bez duplikatu). Podobny tytuł tych samych
wykonawców → nowy utwór + pozycja do sprawdzenia.

**Strony publiczne:**

- `/artists` i `/artists/[slug]` — profil: nazwa, „Also known as” (aliasy), sety, zweryfikowane utwory
  z liczbą odtworzeń.
- `/tracks` i `/tracks/[slug]` — utwór: wykonawcy (linki do profili), remikser, lista setów z czasem
  (link do YouTube w danej sekundzie), inne wersje.
- Na stronie seta: wykonawcy linkują do profili, zweryfikowane utwory do stron utworów z oznaczeniem
  „Verified”.

**Widoczność i indeksowanie (osobno od istnienia rekordu):**

- Artysta jest publiczny, gdy ma opublikowany set albo zweryfikowany utwór w opublikowanym secie.
  Indeksowany, gdy ma zaindeksowany set albo ≥ 3 zweryfikowane odtworzenia; inaczej noindex.
- Utwór jest publiczny po pierwszym opublikowanym secie, a indeksowany od 2 setów.
- Po każdym zapisie, publikacji i cofnięciu do szkicu przeliczam set, jego artystów i utwory (także
  te, które z seta właśnie zniknęły).
- SEO: tytuły bez marki („Agents Of Time DJ Sets & Tracklists”, „DJ Isaac I Want You (Extended Mix)”),
  canonical, Open Graph (`profile` / `music.song`), Twitter. JSON-LD (MusicGroup z `alternateName`;
  MusicRecording) tylko na stronach indeksowanych. Sitemap obejmuje tylko indeksowane strony artystów
  i utworów.
- Listy `/artists` i `/tracks` są noindex, dopóki nie ma w nich ani jednej strony indeksowanej.

**Panel redakcji:**

- `/admin/artists` — lista ze stanem strony.
- `/admin/artists/[id]` — aliasy (dodaj/usuń). Alias zajęty przez innego artystę jest odrzucany
  z podpowiedzią, by scalić przez kolejkę.
- `/admin/review` — kolejka „możliwe duplikaty” z przyciskami „Same — merge” / „Different”. Scalenie
  przenosi sety, kredyty utworów i odtworzenia; nazwy stają się aliasami. Stary adres przekierowuje
  (308 = odpowiednik 301), a decyzja jest zapisana w logu scaleń. Nic nie scala się automatycznie.

## Testy

| Obszar                                                                                                                                                                                                                                                                                                 | Wynik                                              |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------- |
| Lint (0 ostrzeżeń), formatowanie, typecheck                                                                                                                                                                                                                                                            | VERIFIED                                           |
| Testy jednostkowe — 255 (m.in. kredyty, zasady SEO artystów/utworów, JSON-LD, walidacja „Verified”)                                                                                                                                                                                                    | VERIFIED                                           |
| Migracje Drizzle (2× na pustej bazie)                                                                                                                                                                                                                                                                  | VERIFIED                                           |
| Testy na PostgreSQL — 50 (zweryfikowany wiersz → utwór, brak duplikatów, podobny tytuł → kolejka bez scalenia, podział kolaboracji, indeksowanie po 2. secie i cofnięcie po zdjęciu seta, aliasy i rozpoznawanie przez alias, scalenie artystów i utworów z przekierowaniem, „Different” bez scalenia) | VERIFIED                                           |
| Build produkcyjny + brak sekretów w plikach przeglądarki                                                                                                                                                                                                                                               | VERIFIED                                           |
| E2E — 56 (nowe: link z seta do strony utworu, profil artysty indeksowany z JSON-LD, listy i sitemap, alias w panelu → na profilu, kolejka → scalenie → przekierowanie, axe na profilu)                                                                                                                 | VERIFIED                                           |
| Zrzuty ekranu (profil artysty, kolejka) — obejrzane                                                                                                                                                                                                                                                    | VERIFIED                                           |
| Działanie na serwerze SEOHOST                                                                                                                                                                                                                                                                          | NOT VERIFIED (wdrożenie dopiero po Twojej zgodzie) |

## Ograniczenia i uwagi

- Strony utworów nie scalają się po aliasach tytułów — tylko ręcznie przez kolejkę.
- Pole „Confirmed” (oficjalne potwierdzenie przez artystę lub label) pozostaje osobnym, późniejszym
  krokiem — „Verified” oznacza weryfikację redakcji.
- W kolejce widać pary z danych testowych CI, np. nazwy różniące się tylko liczbą — na produkcji
  będą tylko prawdziwe podobieństwa.
- Wykonawców w panelu nie da się jeszcze przemianować ani ręcznie scalić poza kolejką.
