# ETAP 10 — konta i profile użytkowników (raport)

Data: 2026-11-25 · Ostatni zielony przebieg CI: `45604861878` (+ poprawka odstępu w ustawieniach).

## Dostosowanie do decyzji „bez Supabase”

Plan zakładał Supabase Auth i RLS. Zgodnie z Twoją decyzją wszystko działa na naszym serwerze
i w PostgreSQL na SEOHOST:

- Supabase Auth zastępuje nasz moduł kont (etap 09) i linki e-mail z tego etapu.
- Rolę RLS pełnią sprawdzenia po stronie serwera: każde zapytanie o prywatne dane filtruje po
  właścicielu z sesji, nigdy po danych z przeglądarki. Pokazują to testy.
- RLS w samym PostgreSQL nie dawałby tu dodatkowej ochrony, bo aplikacja łączy się jednym
  kontem bazy.

## Co powstało

**Linki e-mail** (jednorazowe; w bazie tylko hash tokenu; nowy link unieważnia poprzedni):

- logowanie bez hasła — 15 minut,
- potwierdzenie adresu po rejestracji — 24 godziny,
- reset hasła — 1 godzina; wylogowuje inne urządzenia,
- zmiana e-maila — link idzie na nowy adres, 24 godziny.

Link otwiera najpierw stronę z przyciskiem, żeby skanery poczty nie zużyły go same. Odpowiedź na
prośbę o link jest zawsze taka sama, więc nie da się sprawdzić, czy konto istnieje. Limity
działają na adres e-mail i na sieć.

**Sesje:** logowanie, wylogowanie, 30 dni, ciasteczko httpOnly. Zmiana hasła zostawia
zalogowane bieżące urządzenie, a pozostałe wylogowuje.

**Potwierdzony e-mail** jest wymagany do zgłoszeń i głosów, gdy poczta jest włączona — to
ochrona przed kontami-śmieciami. Na koncie jest baner „Confirm your email” z ponownym wysłaniem.

**Ustawienia** (`/account/settings`): nazwa wyświetlana, publiczny profil (domyślnie wyłączony),
zmiana hasła, zmiana e-maila, usunięcie konta.

**Profil publiczny** (`/members/<nazwa>`): tylko jeśli członek go włączy. Pokazuje nazwę, datę
dołączenia i zaakceptowane zgłoszenia w opublikowanych setach — bez e-maila i bez otwartych
zgłoszeń. Strona jest noindex. Nazwa przy sugestii na stronie seta linkuje do profilu, jeśli jest
publiczny.

**Historia wkładu** (`/account`): liczniki (wszystkie, czekające, przyjęte, nieprzyjęte) liczone
z tych samych zgłoszeń co lista i historia z etapu 09.

**Poczta:**

- produkcja: SMTP na skrzynce contact@taleofmusic.com (nodemailer, TLS);
- testy: e-maile zapisywane jako pliki, które czytają testy;
- bez konfiguracji funkcje e-mail są wyłączone, a strony mówią o tym wprost.

## Testy (GitHub Actions)

| Obszar                                                                                                                                                                                                                                                                                                     | Wynik                                            |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| Lint, formatowanie, typecheck                                                                                                                                                                                                                                                                              | VERIFIED                                         |
| Testy jednostkowe — 304                                                                                                                                                                                                                                                                                    | VERIFIED                                         |
| Migracje (2× na pustej bazie)                                                                                                                                                                                                                                                                              | VERIFIED                                         |
| Testy na PostgreSQL — 85 (link działa raz i tylko do swojego celu; wygasa; nowy unieważnia stary; w bazie tylko hash; reset hasła wylogowuje inne urządzenia; zmiana e-maila dopiero po potwierdzeniu; profil prywatny do włączenia i bez e-maila; zmiana hasła wymaga bieżącego i zostawia to urządzenie) | VERIFIED                                         |
| Build + brak sekretów w plikach przeglądarki                                                                                                                                                                                                                                                               | VERIFIED                                         |
| E2E — 90 (rejestracja → e-mail → potwierdzenie; link jednorazowy; logowanie linkiem; ta sama odpowiedź dla nieznanego adresu; reset hasła; ustawienia, profil publiczny on/off (404), zmiana hasła; brak dostępu do cudzego zgłoszenia; przepływ społeczności z potwierdzeniem e-maila; usunięcie konta)   | VERIFIED                                         |
| Zrzuty (konto, ustawienia) — obejrzane                                                                                                                                                                                                                                                                     | VERIFIED                                         |
| Wysyłka prawdziwych maili przez SMTP SEOHOST                                                                                                                                                                                                                                                               | NOT VERIFIED (skrzynka powstanie przy wdrożeniu) |
| Serwer SEOHOST                                                                                                                                                                                                                                                                                             | NOT VERIFIED (wdrożenie po Twojej zgodzie)       |

## Do wdrożenia

- W DirectAdmin: skrzynka contact@taleofmusic.com (hasło wpiszesz Ty) oraz zmienne
  `MAIL_TRANSPORT=smtp`, `SMTP_HOST`, `SMTP_PORT=465`, `SMTP_USER`, `SMTP_PASSWORD`.
- Rekordy SPF/DKIM domeny, żeby maile nie trafiały do spamu — sprawdzę w panelu przy wdrożeniu.

## Ograniczenia

- Nie ma logowania przez Google ani Facebooka (nie było w zakresie).
- Usunięcie konta nie wymaga linku e-mail — wystarczy hasło i wpisanie DELETE.
