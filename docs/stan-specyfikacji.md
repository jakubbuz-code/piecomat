# Stan realizacji specyfikacji (audyt luk)

Stan na: 2026-12-06, gałąź `faza-koncowa` – wersja końcowa po scaleniu `faza-e-luki`, `faza-e-platnosci`, `faza-e-wdrozenie` i `faza-e-jakosc`.
Tabele poniżej opisują audyt luk (kolumna „poprawka” = gałąź `faza-e-luki`); stan po scaleniu – sekcja „Stan po scaleniu (wersja końcowa)”.
Legenda: **gotowe** – działa na bazie danych; **częściowo** – działa, ale brakuje elementu ze specyfikacji; **tylko demo** – ekran istnieje, ale pokazuje dane pokazowe z kodu (`src/lib/demo/*`) lub formularz nic nie zapisuje; **brak** – nie ma.
Kolumna „poprawka” – co uzupełniono w tej gałęzi (wszystkie pozycje z tej kolumny są zrobione i pokryte testami). Kolumna „czeka na” – dane lub decyzje właściciela. Bieżące braki danych widać w panelu: **/panel/do-weryfikacji**.
Tematy prowadzone w czasie audytu przez inne gałęzie – **teraz scalone i gotowe** (szczegóły niżej): płatności klienta i weryfikacja przed płatnością, zamówienia do hurtowni od klienta, regulamin sprzedaży, ceny na stronie publicznej (`faza-e-platnosci`); e2e, mobile, WCAG, analityka (`faza-e-jakosc`); instrukcja wdrożenia, monitoring, test kopii, okresowe kontrole linków / cen / ZUM (`faza-e-wdrozenie`).

## Stan po scaleniu (wersja końcowa)

| Obszar | Stan | Czeka na |
|---|---|---|
| Płatność za zatwierdzony zestaw (ekran 10, etap 15) | **gotowe**: zamówienie klienta w strefie klienta tylko po zatwierdzeniu konfiguracji przez instalatora, płatność przez adapter operatora (atrapa: `PLATNOSCI_TRYB=test` / tryb demo), webhook z podpisem (`PLATNOSCI_WEBHOOK_SEKRET`), księga wpłat (zaliczka, dopłata, zwroty, współbieżność), statusy, odstąpienie od umowy, zamówienie do hurtowni e-mailem, zdarzenia CRM, marża, ceny publiczne z bazy, panel /panel/sprzedaz | wybór operatora płatności i umowa; treść regulaminu sprzedaży (prawnik – teraz szkic w wersji 1) |
| Regulamin sprzedaży | **gotowe** (wersjonowany, /regulamin-sprzedazy, edycja w /panel/sprzedaz/ustawienia) | treść od prawnika |
| Testy end-to-end (etap 16) | **gotowe**: Playwright `npm run e2e` – ścieżka klienta, panele (każda pozycja menu), role, kryteria akceptacji sekcji 19, telefon 390×844, dostępność, analityka; formularze paneli zachowują wybory po błędzie walidacji | – |
| Mobile i WCAG (podstawy) | **gotowe** (skip link, fokus, cele dotyku, tabele, etykiety) | audyt dostępności przez zewnętrzną osobę – decyzja |
| Analityka | **gotowe** – tylko po zgodzie statystycznej, adapter `ANALITYKA_DOSTAWCA` (domyślnie wyłączona) | wybór dostawcy analityki |
| Wdrożenie (docs/wdrozenie.md) | **gotowe**: staging i produkcja, zmienne, sekrety, aktualizacja, wycofanie (`deploy/wdroz.sh`, `deploy/wycofaj.sh`), migracje | serwer produkcyjny, domena, DNS |
| Monitoring i alerty | **gotowe**: /api/zdrowie, monitor (`deploy/monitor.sh`, usługa w compose), alert po 3 błędach (e-mail – atrapa, opcjonalnie `ALERT_WEBHOOK_URL`), logi błędów JSON (tabela BladSerwera, 30 dni), /panel/system | dostawca e-mail i adres `EMAIL_AWARYJNY` |
| Kopie i test odtworzenia | **gotowe** (`deploy/kopia.sh` z rotacją, `deploy/test-odtworzenia.sh`, stan w /panel/system) | miejsce kopii poza serwerem |
| Zadania kontrolne (linki producentów, wiek cen, lista ZUM) | **gotowe** – wynik na liście „do weryfikacji”, danych nie zmieniają | źródło listy ZUM, próg wieku ceny |
| Seed produkcyjny | **gotowe**: `npm run db:seed:produkcja` – tylko słowniki (województwa, kategorie, atrybuty, produkty z listy startowej bez parametrów, pozycje prac bez stawek, pusta reguła dotacji v1, wyłączone oferty dodatkowe), zero rekordów `demo`; `deploy/pierwsze-uruchomienie.sh` wybiera seed wg `DEMO_MODE` | – |
| Strony publiczne z bazy | **gotowe**: wszystkie strony czytające bazę renderowane przy żądaniu (m.in. /porownaj), build nie wymaga bazy | – |

## Najważniejsze luki przed startem publicznym (kolejność prac – wszystkie uzupełnione w tej gałęzi)

1. **Lokalizacja z kodu pocztowego** – zapytania i wycena używały pokazowego mapowania kilku kodów (`src/lib/demo/regiony.ts`), a każdy nieznany kod trafiał do „małopolskie / nieznany (demo)”. To psuło przydział instalatora i cennik regionalny.
2. **Katalog na stronie publicznej** – produkty, kategorie, atrybuty i osprzęt na stronie były czytane ze stałych w kodzie, a nie z bazy; zmiany z panelu produktów nie trafiały na stronę.
3. **Szczegóły zapytania w panelu nadzoru** – tylko demo; nadzór nie widział pełnej konfiguracji, zgód i logu dostarczenia zapytania z bazy.
4. **Lista „do weryfikacji”** – tylko demo, tylko produkty.
5. Porównanie źródeł ciepła – założenia (ceny paliw, sprawności, horyzont) na stałe w kodzie z wartościami pokazowymi; brak PDF i dołączenia do zapytania.
6. Treści zgód bez wersjonowania (wersja „1” na stałe), brak umowy instalatora z Piecomatem.
7. Producenci / licencje / grafiki – tylko demo, brak zatwierdzania grafik.
8. Poradniki jako obiekty TS (nie MDX), poradnik PDF tylko z pliku spoza repozytorium, sloty reklamowe w e-mailu i PDF nieosadzone.

## Strona publiczna (sekcja 18)

| # | Ekran | Stan przed | Poprawka w tej gałęzi | Czeka na |
|---|---|---|---|---|
| 1 | Strona główna | gotowe (hasło, 3 pytania, kafelki, „Nie wiem”, pas dotacji, miejsce partnera, stopka) | – | – |
| 2 | Ankieta „nie wiem, co wybrać” | gotowe (jawne reguły punktowe, przejście do doboru / porównania) | – | – |
| 3 | Dobór krok po kroku | gotowe (pasek postępu, zapis postępu, 7 pól + „chcę dokładniej”) | – | strefy klimatyczne z normy |
| 4 | Wynik: 3 wersje, schemat, BOM, komin, wycena, dotacja, instalator | częściowo – katalog z kodu, lokalizacja demo | katalog i lokalizacja z bazy | dane produktów, schematy, cenniki |
| 5 | Karta produktu | częściowo – katalog z kodu | katalog z bazy, grafiki tylko z zielonym statusem; cena publiczna z bazy (po scaleniu) | parametry producentów, cenniki |
| 6a | Porównywarka urządzeń (filtry, 2–4 obok siebie) | częściowo – katalog z kodu | katalog z bazy | – |
| 6b | Porównanie źródeł ciepła z wykresem | częściowo – założenia na stałe w kodzie, brak PDF | założenia w panelu (puste = „do weryfikacji”), PDF, dołączenie do zapytania | ceny paliw, sprawności domyślne, horyzont |
| 7 | Kalkulator wyceny | częściowo – katalog z kodu, lokalizacja demo | katalog i lokalizacja z bazy | stawki prac |
| 8 | Formularz zapytania (≤5 pól + zgody) i formularz poradnika | częściowo – treści zgód na stałe, wersja 1 | treści zgód z bazy z wersjami | treść zgód (prawnik) |
| 9 | Upload zdjęć, status weryfikacji | gotowe | – | – |
| 10 | Płatność za zatwierdzony zestaw | – | gotowe po scaleniu `faza-e-platnosci` (atrapa operatora) | operator płatności |
| 11 | Poradniki (MDX) z wejściem do doboru | częściowo – obiekty TS | pliki `content/poradniki/*.mdx` (bezpieczny podzbiór MDX bez zależności: nagłówki, akapity, listy, linki, `<WejscieDoDoboru>`, `<Uwaga>`); nowy szkic „Czyste Powietrze – od czego zacząć”; test pilnuje braku liczb | akceptacja treści i daty aktualizacji; pełny MDX (JSX) wymaga dodania pakietu `@next/mdx` – decyzja |
| 12 | Rejestracja instalatora | gotowe (NIP, obszar, kategorie, certyfikaty, OC) | – | dostęp do API białej listy / CEIDG / KRS |
| 13 | Strefa klienta przez link | gotowe | – | – |
| 15 | Formularz poradnika PDF | częściowo – PDF tylko z pliku `PORADNIK_PDF` | PDF generowany z poradnika MDX z `pdf: tak` (wersja = skrót treści, data aktualizacji i status szkicu w PDF); `PORADNIK_PDF` nadal ma pierwszeństwo | treść i data aktualizacji poradnika Czyste Powietrze |

## Panel nadzoru / admina (sekcja 18)

| Pozycja | Stan przed | Poprawka w tej gałęzi | Czeka na |
|---|---|---|---|
| Produkty (lista) | tylko demo | lista z bazy | – |
| Produkty (edycja) | gotowe (z bazy, ceny, historia) | – | parametry z dokumentów producentów |
| Kategorie, atrybuty, klasy sprzętu | tylko demo (przełącznik A/B nic nie zapisuje) | kategorie z bazy, zapis poziomu A/B i „bez montażu” | – |
| Dokumenty producentów | częściowo (pole dokumentów w produkcie) | panel producenta: dokumenty, statusy licencji | dokumenty producentów |
| Wymagania kominowe | gotowe (w edycji produktu) | – | wartości z DTR |
| Schematy producentów i reguły (zatwierdzanie) | gotowe | – | schematy producentów |
| Ceny i import | gotowe | – | cenniki hurtowni |
| Cenniki regionalne | gotowe | – | stawki |
| Przegląd cenników instalatorów i odchyleń | gotowe | – | – |
| Współczynniki obliczeń | gotowe (zatwierdzanie) | założenia porównania źródeł ciepła | wartości po kalibracji |
| Reguły dotacji i antysmogowe | gotowe (puste do uzupełnienia) | – | treść reguł z NFOŚiGW i uchwał |
| Instalatorzy (weryfikacja, aktywacja, certyfikaty) | gotowe | – | – |
| Przydziały województwo / powiat | gotowe | – | – |
| Zapytania i log dostarczenia | częściowo – lista z bazy, szczegóły tylko demo | szczegóły zapytania z bazy (dane, wynik, zgody, dostarczenia, załączniki) | – |
| Zgłoszenia niepoprawnych zapytań | gotowe | – | – |
| Weryfikacje | gotowe (u instalatora, historia) | – | – |
| Zamówienia | gotowe (hurtownie) | – | – |
| Statusy licencji | tylko demo | statusy licencji producenta i grafik z bazy, zatwierdzanie grafik | zgody producentów |
| Lista „do weryfikacji” | tylko demo, tylko produkty | zbiorcza lista z bazy (13 obszarów: produkty, komin, ceny, cenniki prac, grafiki, licencje producentów, schematy, współczynniki i założenia porównań, kody/strefy, dotacje, przepisy, treści zgód i umowa, poradniki) z kolumną „czeka na”; licznik w menu z bazy | – |
| Przełączniki i parametry modułów (15) | gotowe | – | – |
| Kampanie reklamowe | gotowe | sloty e-mail i PDF osadzone | – |
| Partnerzy ofert dodatkowych i finansowania | gotowe (mock) | – | wybór partnerów |
| Raporty | gotowe | – | – |
| Treści zgód (wersjonowane) | brak | edycja i wersje treści zgód | treść zgód (prawnik) |
| Umowa instalatora | brak | wgrywanie treści, wersje, log akceptacji | treść umowy |
| Kody pocztowe i regiony (TERYT) | brak (tabele puste) | import CSV kodów pocztowych z gminą/powiatem/województwem | plik PNA/TERYT |
| Pulpit nadzoru | tylko demo | liczniki i ostatnie zapytania z bazy | – |
| Łączniki CRM | tylko demo | – | dostęp do API CRM (sekcja 20) |

## Panel instalatora (sekcja 12)

| Pozycja | Stan przed | Poprawka w tej gałęzi | Czeka na |
|---|---|---|---|
| Skrzynka zapytań, przyjęcie / odrzucenie z powodem, statusy | gotowe (z bazy) | – | – |
| Podgląd konfiguracji, BOM, zdjęć | gotowe | – | – |
| Weryfikacja konfiguracji (sekcja 11) | gotowe | – | – |
| Cennik prac | gotowe | – | – |
| Kategorie i obszar działania, dostępność (wstrzymanie) | tylko demo | zapis z bazy: województwa, powiaty, kategorie, wstrzymanie (log audytu) | – |
| Firma, certyfikaty, przypomnienie o wygaśnięciu | tylko demo (lista), brak przypomnień | dane kontaktowe, certyfikaty i polisa OC z plikiem (żółty → nadzór), przypomnienie w menu i na pasku | próg przypomnienia (roboczo 30 dni, jak w makiecie) – potwierdzenie; e-mail z przypomnieniem – po wyborze dostawcy e-mail |
| Integracja: webhook (URL, klucz, HMAC, test), CRM, e-mail; dokumentacja API; statusy przez API | gotowe | – | – |
| Portfel | gotowe | – | sposób fakturowania doładowań |
| Umowa z Piecomatem | brak | akceptacja wersji w panelu, log (konto, IP, data), pasek przy nowej wersji | treść umowy; decyzja, czy brak akceptacji nowej wersji wstrzymuje przekazywanie zapytań (teraz: nie blokuje) |

## Moduły (sekcja 15)

| Moduł | Stan | Czeka na |
|---|---|---|
| 15a Czas reakcji | gotowe | limity czasu |
| 15b Opinie (wyłączone) | gotowe | zasady publikacji opinii |
| 15c Przeglądy i serwis | gotowe | interwały z DTR |
| 15d Pomoc we wniosku | gotowe | lista dokumentów programu |
| 15e Finansowanie (mock) | gotowe | partner i jego parametry |
| 15f Oferty dodatkowe | gotowe | partnerzy |
| 15g Reklamy | częściowo → gotowe: slot „email-sekcja” (e-mail z poradnikiem, sekcja tekstowa „REKLAMA” na końcu) i „pdf-sekcja” (osobna ostatnia strona PDF wyceny i porównania do pobrania; załącznik do zapytania bez reklam); bez zliczania wyświetleń w e-mailu i PDF | reklamodawcy |
| 15h Raporty | gotowe | – |
| 15i Portfel i KSeF (test) | gotowe | decyzja księgowej, dostęp KSeF |
| 15j Centralka (mock) | gotowe | operator VoIP |
| Połączenia pomostowe instalator–klient | gotowe (atrapa operatora) | operator, `NUMER_PIECOMATU`, decyzje Kuby (wartości domyślne, tryb rozliczenia), okres nagrań z IOD |

## Zgody i strona prawna (sekcja 17)

| Pozycja | Stan przed | Poprawka w tej gałęzi | Czeka na |
|---|---|---|---|
| Osobne, domyślnie niezaznaczone zgody (kontakt, marketing, przekazanie instalatorom, partnerzy, przeglądy) | gotowe | – | – |
| Treści zgód konfigurowalne | brak (na stałe w kodzie) | tabela wersji treści, edycja w panelu, formularze pokazują aktualną treść i zapisują jej wersję | treści od prawnika |
| Umowa instalatora (wgrywana, wersjonowana, log) | brak | gotowe | treść umowy |
| Log zgód: wersja, data, IP, formularz | gotowe | wersja = aktualna wersja treści | – |
| Polityka prywatności, regulamin, baner cookies | gotowe (szkice) | – | treść prawna |
| Bez sugerowania serwisu rządowego | gotowe | – | – |

## Sekcje 4–10, 16 (skrót)

| Sekcja | Stan | Czeka na |
|---|---|---|
| 4 Kategorie, poziom A/B z panelu | częściowo → przełącznik zapisuje w bazie (ta gałąź); strona czyta poziom z bazy | – |
| 5 Model produktu, atrybuty, ocena | gotowe w bazie; strona z bazy (ta gałąź) | parametry |
| 5a Wymagania kominowe | gotowe | dane z DTR |
| 5b Zdjęcia i licencje | częściowo → zatwierdzanie grafik i publikacja tylko „zielonych” (ta gałąź) | zgody producentów |
| 5c Seed | gotowe | – |
| 6 Ceny, historia, marże | gotowe | cenniki |
| 7 Silnik doboru | gotowe; strefa klimatyczna z gminy | strefy z normy, kalibracja |
| 8 Schematy i zestawy | gotowe | schematy |
| 8a Porównywarki | częściowo → gotowe (ta gałąź) | założenia |
| 9 Cenniki prac | gotowe | stawki |
| 10 Kalkulator, dotacje, antysmog | gotowe | reguły |
| 16 Fundamenty | gotowe; monitoring, kopie, kontrole okresowe, e2e – gotowe po scaleniu | – |

## Czeka na właściciela – zbiorczo

Dane (puste pola = „do weryfikacji” na stronie, nic nie jest zgadywane):
- plik PNA z kodami TERYT (import: /panel/regiony, format CSV `kod_pocztowy;teryt_gminy;gmina;powiat;wojewodztwo[;strefa_klimatyczna]`); strefy klimatyczne gmin z normy;
- ceny energii i paliw, sprawności domyślne i horyzont porównania źródeł ciepła (/panel/wspolczynniki, grupy „porownanie.*”);
- parametry i dokumenty producentów, wartości wymagań kominowych z DTR, zgody producentów na zdjęcia i schematy;
- cenniki hurtowni, stawki prac, reguły dotacji i uchwały antysmogowe;
- treści zgód i umowy instalatora od prawnika (/panel/tresci-prawne – nowa wersja = nowy numer; obecne zgody to tekst startowy w wersji 1);
- treść i data aktualizacji poradników (content/poradniki/*.mdx), w tym poradnika Czyste Powietrze do PDF.

Decyzje:
- operator płatności, dostawca e-mail / SMS, dostawca analityki (teraz atrapy za adapterami);
- czy brak akceptacji nowej wersji umowy wstrzymuje przekazywanie zapytań instalatorowi (teraz: tylko przypomnienie);
- czy PDF porównania źródeł dołączony do zapytania ma iść także w webhooku / CRM (teraz: tylko jako plik zapytania w panelu);
- czy dodać pakiet MDX (`@next/mdx`) – teraz bezpieczny podzbiór bez zależności;
- próg przypomnienia o wygasających certyfikatach (roboczo 30 dni) i e-mail z przypomnieniem po wyborze dostawcy e-mail;
- kryteria oceny produktu (ocena na stronie z bazy = brak, dopóki nie ma kryteriów);
- osprzęt w bazie: dopóki baza nie ma osprzętu, w trybie DEMO_MODE zestaw używa osprzętu pokazowego (oznaczonego „demo”).

Pozostałe ekrany „tylko demo”: łączniki CRM (czeka na dostęp do API), integracje instalatora pokazują demo tylko bez bazy.
