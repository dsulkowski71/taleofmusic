# ETAP 09 — społeczność, ID Hunter i moderacja (raport)

Data: 2026-11-25 · Ostatni zielony przebieg CI: `45590447262`.

## Co powstało

**Konta.** Rejestracja (nazwa wyświetlana, e-mail, hasło min. 10 znaków), logowanie, wylogowanie,
usuwanie konta (hasło + wpisanie DELETE).

- Hasła: scrypt z solą, parametry z listy OWASP dobrane pod limity hostingu.
- Sesje: losowy token w ciasteczku httpOnly/SameSite=Lax/Secure, w bazie tylko jego hash.
- Ten sam komunikat dla złego e-maila i złego hasła. Zablokowane konto jest traktowane jak
  wylogowane.
- Role: `user`, `moderator`, `admin`. Redaktor (hasło do panelu) nadaje role w `/admin/users`.

**Zgłoszenia** (pod tracklistą każdego seta i z ID Hunter):

- identyfikacja ID (wiersz oznaczony jako ID),
- korekta wiersza,
- brakujący utwór (wymagany czas).

Każde zgłoszenie ma artystę i tytuł, opcjonalnie wersję, wyjaśnienie i link-dowód (tylko https).
Wiersz jest zapamiętywany razem z pozycją i „zdjęciem” stanu, bo zapis seta przepisuje wiersze.

**ID Hunter** (`/id-hunter`): lista niezidentyfikowanych utworów z opublikowanych setów, link
„Listen at 4:30” do YouTube i przycisk „I know this track” prowadzący prosto do formularza
z wybranym wierszem. Niezalogowany przechodzi przez logowanie lub rejestrację i wraca do formularza.

**Historia dla zgłaszającego** (`/account`, `/account/submissions/[id]`): statusy, notatki
moderatora, dowody, możliwość dodania dowodu, dopóki zgłoszenie jest otwarte. Dodanie dowodu po
prośbie przenosi je do „Under review”.

**Moderacja** (`/moderation` dla kont moderator/admin, `/admin/moderation` dla redaktora):

- kolejka (najstarsze otwarte najpierw) z filtrami statusów;
- akcje: Accept, Reject, Ask for evidence, Mark under review, Mark duplicate (z wyborem
  oryginału);
- notatka wymagana przy odrzuceniu i prośbie o dowód;
- Accept zapisuje utwór w trackliście jako _Verified_ i łączy go ze stroną utworu (moderator może
  poprawić pisownię). `officially_confirmed` nigdy nie jest ustawiane — takiej akcji nie ma;
- zamknięte zgłoszenia nie przyjmują dalszych decyzji, dowodów ani głosów.

**Audyt:** każda zmiana trafia do `submission_events` (kto, rola, z jakiego do jakiego statusu,
notatka, czas). Tabela tylko przyrasta.

**Głosy:** 👍/👎 innych członków, widoczne jako opinia („Community suggestions — not confirmed”).
Nie można głosować na własne. Głosy nie zmieniają statusu ani tracklisty.

**Ochrona przed spamem i nadużyciami:**

- pole-pułapka dla botów, limit linków w tekstach;
- limit 10 zgłoszeń na godzinę na konto (w bazie) oraz limity na adres: logowanie, rejestracja,
  zgłoszenia, głosy;
- odrzucanie identycznych zgłoszeń;
- walidacja po obu stronach;
- teksty nigdy nie są renderowane jako HTML, linki mają `nofollow ugc noopener`.

## Dodatkowo (Twoje pytanie o prawa autorskie)

- **Strony prawne:** `/privacy` (opisuje faktyczne przetwarzanie danych, sekcję YouTube API
  z linkami do YouTube Terms of Service i Google Privacy Policy oraz prawa z RODO) i `/terms`.
  Tekst jest nasz, nie kopiowany; to szkic do sprawdzenia przez prawnika.
- **Zgłaszanie treści** (`/report`, link w stopce i na stronie seta): prawa autorskie (z
  oświadczeniem w dobrej wierze), błędne informacje, dane osobowe, nadużycia. Obsługa w
  `/admin/reports`.
- **Retencja danych YouTube:** tytuły i opisy z YouTube są kasowane po 30 dniach, miniatura
  zastępowana standardowym adresem z identyfikatora filmu. Czyszczenie działa przy każdym imporcie
  oraz przez `POST /api/maintenance` z tokenem (do podpięcia w cronie DirectAdmin przy wdrożeniu).
- W rejestracji jest akceptacja regulaminu i informacja o wieku (16+).

## Testy (GitHub Actions)

| Obszar                                                                                                                                                                                                                                                                                                             | Wynik                                      |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------ |
| Lint, formatowanie, typecheck                                                                                                                                                                                                                                                                                      | VERIFIED                                   |
| Testy jednostkowe — 304 (walidacja zgłoszeń, dowodów, decyzji, rejestracji, raportów; hashowanie haseł)                                                                                                                                                                                                            | VERIFIED                                   |
| Migracje (2× na pustej bazie)                                                                                                                                                                                                                                                                                      | VERIFIED                                   |
| Testy na PostgreSQL — 78 (pełny cykl: zgłoszenie → prośba o dowód → dowód → akceptacja; głosy bez wpływu na tracklistę; brak `officially_confirmed`; duplikaty i odrzucenia z notatką; wstawienie brakującego utworu w kolejności czasu; limit na godzinę; uprawnienia; usuwanie konta; raporty; retencja YouTube) | VERIFIED                                   |
| Build + brak sekretów w plikach przeglądarki                                                                                                                                                                                                                                                                       | VERIFIED                                   |
| E2E — 83 (ID Hunter → rejestracja → zgłoszenie; moderacja zamknięta dla gości i zwykłych członków; prośba o dowód → dowód → akceptacja → „Verified”; nadanie roli moderatora; raport strony; strony prawne + axe; usunięcie konta)                                                                                 | VERIFIED                                   |
| Zrzuty (moderacja, kolejka) — obejrzane                                                                                                                                                                                                                                                                            | VERIFIED                                   |
| Serwer SEOHOST                                                                                                                                                                                                                                                                                                     | NOT VERIFIED (wdrożenie po Twojej zgodzie) |

## Do uzupełnienia przed startem (potrzebuję od Ciebie)

- Dane operatora do stron prawnych: nazwa firmy lub imię i nazwisko, adres, e-mail kontaktowy.
  Wpiszę je jako zmienne `NEXT_PUBLIC_OPERATOR_NAME`, `NEXT_PUBLIC_OPERATOR_ADDRESS` i
  `NEXT_PUBLIC_CONTACT_EMAIL`.
- Przegląd `/privacy` i `/terms` przez prawnika.

## Ograniczenia

- Nie ma potwierdzania e-maila ani resetu hasła: wymagają wysyłki maili (SMTP), dołożę po
  podłączeniu skrzynki.
- Limity na adres działają w pamięci jednego procesu.
- Moderator nie edytuje zgłoszenia poza artystą, tytułem i wersją przy akceptacji. Większe zmiany
  robi się w edytorze seta.
