# ETAP 11 — panel administracyjny (raport)

Data: 2026-11-25 · Ostatni zielony przebieg CI: `45612848469`.

## Dostęp i role (sprawdzane na serwerze)

- Do `/admin` wchodzą dwie drogi: hasło redaktora (basic auth z `ADMIN_USERNAME`/`ADMIN_PASSWORD`)
  albo konto z rolą **admin**.
- Rola jest czytana z bazy na podstawie sesji, przy każdej stronie i każdej akcji serwera. Nic,
  co przychodzi z przeglądarki (pola formularza, ciasteczka poza tokenem sesji, nagłówki), nie
  nadaje uprawnień. W bazie trzymamy tylko hash tokenu sesji, więc nie da się go podrobić.
- Gość bez hasła dostaje 401. Zalogowany zwykły członek lub moderator dostaje 404, więc nie widzi
  nawet, że panel istnieje. Moderatorzy dalej mają tylko `/moderation`.
- Admin nie może zmienić własnej roli, żeby nie odciąć się przez pomyłkę.
- **„Service role”:** w naszej architekturze bez Supabase odpowiednikiem są dane dostępowe do bazy
  i sekrety serwera. Są tylko na serwerze. CI buduje aplikację z fałszywym sekretem-wartownikiem
  i sprawdza, że nie trafił do plików przeglądarki.

## Co jest w panelu

**Pulpit** (`/admin`):

- liczniki kolejek: sugestie do moderacji, możliwe duplikaty, otwarte zgłoszenia, szkice,
  opublikowane sety;
- ostatnie decyzje z dziennika.

**Katalog** — artyści, utwory, festiwale (z edycjami), wydarzenia, miejsca:

- listy z wyszukiwaniem (bez polskich znaków i wielkości liter, także po aliasach), filtrem
  statusu (publiczne, szkice, scalone) i stronami po 50;
- karta rekordu:
  - edycja pól;
  - przycisk „Review changes” pokazuje zmiany „było → będzie”, a dopiero potem „Save changes”;
  - aliasy dla każdego rodzaju rekordu, usuwanie z potwierdzeniem;
  - odnośnik do strony publicznej i otwarte duplikaty;
  - historia zmian tego rekordu.
- Adres (slug) nie zmienia się przy edycji, więc linki dalej działają.
- Zmiana nazwy na nazwę innego rekordu jest odrzucana z informacją, że to przypadek do scalenia,
  nie do edycji.
- Daty edycji festiwalu są sprawdzane: koniec nie może być przed początkiem.

**Sety:**

- wyszukiwanie po tytule i wykonawcy, filtr statusu, strony;
- usunięcie seta z serwisu wymaga wpisania jego dokładnej nazwy;
- przy usunięciu set jest ukrywany (`removed`), nie kasowany fizycznie, więc da się to cofnąć.

**Kolejka duplikatów:**

- wyszukiwanie, filtr rodzaju, strony;
- scalenie wymaga drugiego kliknięcia „Merge”;
- nigdy nic nie scala się samo.

**Dziennik decyzji** (`/admin/audit`):

- Każda zmiana z panelu trafia do nowej tabeli `admin_audit_log`. Wpis zawiera: kto, z jaką
  rolą, co, przy jakim rekordzie, krótki opis, stan przed i po, czas.
- Zapisywane są: utworzenie, zapis, publikacja, cofnięcie do szkicu i usunięcie seta; edycje
  rekordów; aliasy; zmiany adresu; scalenia i rozdzielenia; zmiany ról; zamknięcie zgłoszeń.
- Dziennik ma wyszukiwanie i filtr rodzaju.

**Moderacja, zgłoszenia, członkowie** z etapu 09 są w tym samym menu.

## Testy (GitHub Actions)

| Obszar                                                                                                                                                                                                                                                                                              | Wynik                                      |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| Lint, formatowanie, typecheck                                                                                                                                                                                                                                                                       | VERIFIED                                   |
| Testy jednostkowe — 304                                                                                                                                                                                                                                                                             | VERIFIED                                   |
| Migracje (nowa tabela dziennika, 2× na pustej bazie)                                                                                                                                                                                                                                                | VERIFIED                                   |
| Testy na PostgreSQL — 92 (edycja z listą zmian; odmowa cudzej nazwy i złych wartości; kolejność dat edycji; aliasy dla festiwalu; wyszukiwanie bez akcentów, filtr, strony; zapis i wyszukiwanie w dzienniku)                                                                                       | VERIFIED                                   |
| Build + brak sekretów w plikach przeglądarki                                                                                                                                                                                                                                                        | VERIFIED                                   |
| E2E — 96 (pulpit; edycja miejsca z podglądem zmian → wpis w dzienniku; gość 401, członek 404 także na podstronach; nadanie roli admin → konto wchodzi do panelu; admin nie zmieni sobie roli; usunięcie seta tylko po wpisaniu nazwy → dziennik; scalenie z potwierdzeniem; wyszukiwanie w listach) | VERIFIED                                   |
| Zrzuty (pulpit, podgląd zmian) — obejrzane                                                                                                                                                                                                                                                          | VERIFIED                                   |
| Serwer SEOHOST                                                                                                                                                                                                                                                                                      | NOT VERIFIED (wdrożenie po Twojej zgodzie) |

## Ograniczenia

- Usuniętego seta przywraca się na razie przez zmianę statusu w bazie. Przycisk „przywróć” mogę
  dodać później.
- Filtr tekstowy kolejki duplikatów przegląda do 5000 otwartych pozycji. To wystarczy z dużym
  zapasem; przy większej skali trzeba będzie dodać indeks.
- Dziennik nie obejmuje zmian robionych poza panelem (np. automatyczne czyszczenie danych YouTube).
