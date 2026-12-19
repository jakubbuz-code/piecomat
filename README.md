# Piecomat

Platforma piecomat.pl: dobór, porównanie i wycena źródeł ciepła z montażem i szacunkiem dotacji oraz przekazywanie zapytań do instalatorów.

## Stos

- Next.js (App Router) + TypeScript + Tailwind CSS
- PostgreSQL + Prisma (migracje w `prisma/migrations`)
- Czcionki Plus Jakarta Sans i Inter hostowane lokalnie (@fontsource)

## Uruchomienie lokalne

```bash
cp .env.example .env      # uzupełnij DATABASE_URL i SESSION_SECRET
npm install
npx prisma migrate dev
npm run dev               # http://localhost:3000
```

## Konta panelu

Pierwsze konto (np. admina) tworzy się z linii poleceń; hasło podaje się w zmiennej środowiskowej, nie w argumencie:

```bash
KONTO_HASLO='…min. 12 znaków…' npm run konto:utworz -- --email admin@firma.pl --rola admin --imie "Imię"
KONTO_HASLO='…' npm run konto:utworz -- --email biuro@instalator.pl --rola instalator --instalator <id firmy>
KONTO_HASLO='…' npm run konto:utworz -- --email admin@firma.pl --zmien-haslo
```

Nadzór i admin przy pierwszym logowaniu muszą włączyć 2FA (kod z aplikacji, TOTP); do tego czasu widzą tylko stronę konfiguracji. Po 5 nieudanych próbach w 15 minut logowanie na dane konto jest blokowane. Konta demo działają tylko przy `DEMO_MODE=true`.

Konto firmy instalatorskiej działa tylko, gdy firma ma status „aktywny”: zawieszenie lub odrzucenie przez nadzór wyłącza od razu logowanie, otwarte sesje (status sprawdzany w bazie, pamięć podręczna do 15 s) i klucze API.

## E-maile (atrapa) i linki z tokenami

Dostawca e-mail nie jest wybrany, więc wiadomości trafiają tylko do skrzynki nadawczej (`/panel/emaile`, tabela `WiadomoscEmail`). Jednorazowe linki z tokenami (aktywacja konta, zmiana hasła, dosyłanie zdjęć) dostaje wyłącznie dostawca wysyłki; w bazie i w podglądzie nadzoru token jest zamaskowany (`…/konto/aktywuj/[ukryto]`, `…/zdjecia?t=[ukryto]`). Nadzór nie może więc użyć linku za klienta ani instalatora. Dopóki działa atrapa, link aktywacyjny nie dociera do firmy – do testów hasło konta utworzonego przy aktywacji ustawia się poleceniem `konto:utworz -- --email … --zmien-haslo` (wyżej).

Link do zmiany hasła konta, które ma już hasło (cel tokenu „haslo”, ważny 24 h), nadzór wysyła dopiero po zaznaczeniu potwierdzenia, że firma o to prosiła; dotychczasowe hasło działa do ustawienia nowego.

## Testy

- `npm test` – testy jednostkowe i bazodanowe (vitest). Nie obejmują katalogu `e2e/`.
- `npm run e2e` – testy end-to-end całości (Playwright, katalog `e2e/`): ścieżka klienta (strona główna → dobór → wynik → zapytanie ze zgodami → strefa klienta), przyjęcie zapytania przez instalatora, porównywarki, kalkulator, rejestracja instalatora, logowanie kontami demo, każda pozycja menu paneli, kryteria akceptacji z sekcji 19, brak poziomego przewijania na telefonie (390×844), podstawy dostępności (etykiety, alt, nagłówki, fokus, klawiatura) i analityka po zgodzie.
  - Playwright nie jest zależnością projektu (obraz produkcyjny bez przeglądarek). Wystarczy instalacja globalna: `npm i -g playwright` i `npx playwright install chromium`; skrypt `scripts/e2e.mjs` sam ją znajdzie.
  - Serwer startuje automatycznie (`webServer`): seed bazy z `.env` i `next dev` na porcie `E2E_PORT` (domyślnie 3112) z `DEMO_MODE=true`. Działający już serwer na tym porcie jest używany ponownie.
  - Testy zapisują dane w bazie z `.env` (zapytania, zgłoszenie instalatora) – uruchamiaj na bazie lokalnej/testowej, nigdy produkcyjnej.
  - Zrzuty ekranu telefonu: `E2E_ZRZUTY=/tmp/zrzuty npm run e2e -- e2e/mobilne.spec.ts` (pliki poza repozytorium). Inna przeglądarka Chromium: `E2E_CHROMIUM=/ścieżka/do/chrome`.

## Analityka strony

Działa wyłącznie po zgodzie na cookies statystyczne z banera (bez zgody przeglądarka nawet nie pyta serwera o dostawcę). Dostawcę wybiera zmienna `ANALITYKA_DOSTAWCA` (odczyt w czasie działania przez `/api/analityka`):

- puste / `brak` – wyłączona (domyślnie),
- `dziennik` – lokalny podgląd zdarzeń w przeglądarce (`window.pcmAnalityka`, konsola), do sprawdzenia wdrożenia; nic nie jest wysyłane.

Zdarzenia: odsłona strony (adres bez parametrów, tokeny zamaskowane) i etapy lejka zgodne z raportem ścieżki (`src/lib/sciezka`): `START_DOBORU`, `WYNIK`, `ZAPYTANIE`. Zewnętrznego dostawcy nie dodajemy, dopóki właściciel go nie wybierze – będzie to kolejny adapter w `src/lib/analityka/analityka.ts`.

## Zasady

- Nie wymyślamy danych technicznych, cen, stawek ani kwot dotacji. Brak danych = `null` i status „do weryfikacji”; publicznie „wycena po kontakcie”.
- Dane pokazowe są zawsze oznaczone jako „demo”.
- Marka (nazwa, domena, kolory) w `src/config/marka.ts` i plikach `public/logo/`.
- Cały interfejs i treści wyłącznie po polsku.
