# ETAP 12B — przepływy społeczności i SEO (raport)

Data: 2026-11-25 · Ostatni zielony przebieg CI: `45626998100`.

Etap realizuje plan z `docs/ETAP-12A-RAPORT.md`. Migracja (nowy status `withdrawn`) istnieje tylko
w repozytorium i w CI. **Na produkcji nie zastosowano niczego.**

## Co się zmieniło

**Oficjalne potwierdzenie (S1):**

- Ponowny zapis seta w edytorze nie kasuje już flagi „officially confirmed”.
- W edytorze jest przełącznik „Officially confirmed”. Działa tylko dla zweryfikowanego wiersza.
- Zgłoszenia od społeczności nadal nie mogą jej ustawić ani zmienić potwierdzonego wiersza.

**Zgłoszenia na stronie seta (S3, S4, S5, S7):**

- Każdy otwarty wiersz tracklisty ma link „Suggest an edit”, a wiersze ID mają „Submit an ID”.
  Link otwiera formularz z wybranym wierszem. Pod tracklistą jest link „Missing a track”.
- Nazwy akcji w formularzu: Submit an ID, Suggest an edit, Missing a track. Link na stronie seta
  to teraz „Report an error” i prowadzi do tego samego formularza zgłoszeń.
- Wyjaśnienie „How do you know?” jest wymagane (min. 10 znaków), dowód zostaje opcjonalny.
- „Suggest an edit” obejmuje wykonawcę, tytuł, wersję i czas startu. Puste pola zostawiają
  obecną wartość, a zgłoszenie bez żadnej zmiany jest odrzucane.
- „Missing a track” wymaga czasu. Drugie zgłoszenie w promieniu ±15 s od otwartego lub
  przyjętego jest blokowane z prośbą o głos.
- Komunikat o błędzie nie czyści już tego, co użytkownik wpisał w formularzu.

**Your contributions (S2, S8):**

- Pokazują status, historię, notatki moderatora i dowody (było wcześniej) oraz mają strony.
- Nowe: przycisk „Withdraw” przy otwartym zgłoszeniu, z potwierdzeniem i wpisem w historii.
  Wycofanego zgłoszenia nie da się moderować ani na nie głosować.

**Moderacja (S6):**

- Kolejki: All, IDs oraz Edits & missing tracks.
- Filtr statusu (w tym Withdrawn), wyszukiwanie po secie, wykonawcy i tytule, strony po 50.
- Na liście edycji widać obecny wiersz („Now: …”) obok propozycji.
- Akcje bez zmian: Accept, Reject, Ask for evidence, Mark under review, Mark duplicate.
- Dane seta zmieniają się wyłącznie po Accept.

**SEO strony seta (E1, E2, E3):**

- Description zawiera festiwal lub wydarzenie, miejsce i datę z rekordu seta, jeśli tytuł ich
  jeszcze nie mówi.
- JSON-LD MusicPlaylist ma `recordedAt` (MusicEvent z datą i miejscem) tylko z danych z rekordu.
- Strony artysty i utworu mają BreadcrumbList w JSON-LD.
- Miniatury nadal pochodzą tylko z hostów platform.

**Odtwarzacz (O1, O2):**

- Bez autoplay: osadzenia YouTube (nocookie), SoundCloud i Mixcloud ładują się po kliknięciu,
  a odtwarzanie startuje dopiero przyciskiem w playerze.
- Pod playerem jest komunikat „Player not loading or blocked? Listen on …”.

**Listy publiczne (E5):**

- `/sets`, `/artists`, `/tracks`, `/festivals` i `/events` mają strony po 60 pozycji.
- Strona 2+ ma noindex,follow i własny canonical. Strona 1 to adres bez parametru.

**ID Hunter:** logika bez zmian.

## Testy (GitHub Actions)

| Obszar                                                                                                                                                                                                                                                                                                                                                     | Wynik                                      |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| Lint, formatowanie, typecheck                                                                                                                                                                                                                                                                                                                              | VERIFIED                                   |
| Testy jednostkowe — 310 (wymagane wyjaśnienie, edycja z pustymi polami, description z faktami, `recordedAt`, brak autoplay w adresach osadzeń, parametr strony)                                                                                                                                                                                            | VERIFIED                                   |
| Migracje (2× na pustej bazie)                                                                                                                                                                                                                                                                                                                              | VERIFIED                                   |
| Testy na PostgreSQL — 103 (flaga potwierdzenia przetrwa zapis; potwierdzony wiersz zablokowany dla zgłoszeń; edycja bez zmian odrzucona, tylko czas OK; ±15 s: 14 s i 15 s blokowane, 16 s przechodzi; wycofanie tylko przez autora, potem brak głosów i moderacji; kolejki IDs / edycje, wyszukiwanie, strony; brak zmian w trackliście przed akceptacją) | VERIFIED                                   |
| Build + brak sekretów w plikach przeglądarki                                                                                                                                                                                                                                                                                                               | VERIFIED                                   |
| E2E — 97 (link z wiersza otwiera formularz z wierszem; wymagane wyjaśnienie; brakujący utwór; blokada w 15 s z zachowaniem wpisanych danych; wycofanie z konta; kolejka edycji z „Now:”; JSON-LD artysty z BreadcrumbList; axe)                                                                                                                            | VERIFIED                                   |
| Zrzuty (kolejka edycji, wycofane zgłoszenie) — obejrzane                                                                                                                                                                                                                                                                                                   | VERIFIED                                   |
| Migracja i działanie na serwerze SEOHOST                                                                                                                                                                                                                                                                                                                   | NOT VERIFIED (wdrożenie po Twojej zgodzie) |

## Ryzyka i uwagi

- Zmiana adresu w formularzu, np. kliknięcie innego wiersza, otwiera go od nowa, więc
  wcześniej wpisany tekst znika. To celowe: formularz zawsze pasuje do wybranego wiersza.
- Wyszukiwanie w kolejce ignoruje akcenty w tytule seta, ale nie w proponowanym wykonawcy
  i tytule (tam trzeba wpisać je dokładnie).
- Poza zakresem (z 12A): S9, S10, E4, E6, E7, E8, aktualizacja `BAZA-DANYCH.md` — do 12C1.
