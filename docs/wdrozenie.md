# Instrukcja wdrożenia Piecomatu

Dotyczy serwera netcup (Ubuntu 24.04, 7,7 GiB RAM), na którym działa też **inna aplikacja („taxi”)**.
Piecomat nie może jej dotykać: nie zmieniamy jej vhosta nginx, usług systemd `taxi-*` ani PostgreSQL-a na hoście (port 5432).
Piecomat działa wyłącznie w Dockerze (własna baza w kontenerze, bez portów na zewnątrz) i we własnych plikach vhosta nginx.

Polecenia wpisujesz po zalogowaniu na serwer (`ssh …` z PowerShella). Każdy blok poniżej można wkleić w całości.

## Spis treści

1. [Jak to jest zbudowane](#1-jak-to-jest-zbudowane)
2. [Staging – pierwsze uruchomienie](#2-staging--pierwsze-uruchomienie)
3. [Produkcja – osobny katalog, baza i vhost](#3-produkcja--osobny-katalog-baza-i-vhost)
4. [Zmienne środowiskowe](#4-zmienne-środowiskowe)
5. [Sekrety](#5-sekrety)
6. [Aktualizacja](#6-aktualizacja)
7. [Wycofanie wersji (rollback)](#7-wycofanie-wersji-rollback)
8. [Migracje bazy](#8-migracje-bazy)
9. [Kopie zapasowe i test odtworzenia](#9-kopie-zapasowe-i-test-odtworzenia)
10. [Monitoring, alerty i logi błędów](#10-monitoring-alerty-i-logi-błędów)
11. [Zadania kontrolne (linki, ceny, ZUM)](#11-zadania-kontrolne-linki-ceny-zum)
12. [Checklista przed startem publicznym](#12-checklista-przed-startem-publicznym)

---

## 1. Jak to jest zbudowane

| Element | Staging | Produkcja |
| --- | --- | --- |
| Katalog z kodem | `/opt/piecomat` | `/opt/piecomat-prod` |
| Projekt Docker Compose (`COMPOSE_PROJECT_NAME`) | `piecomat` | `piecomat-prod` |
| Baza danych (wolumen) | `piecomat_baza` | `piecomat-prod_baza` |
| Aplikacja (port tylko na 127.0.0.1) | `127.0.0.1:3100` | `127.0.0.1:3101` |
| Vhost nginx | `piecomat-staging` (`staging.piecomat.pl`, hasło) | `piecomat-produkcja` (`piecomat.pl`, `www` → bez `www`) |
| Gałąź | robocza (np. `faza-…`) | `main` |
| `DEMO_MODE` / `NOINDEX` | `true` / `true` | `false` / `false` |

Usługi w `deploy/docker-compose.yml` (każdy projekt ma własny komplet):

| Usługa | Co robi |
| --- | --- |
| `baza` | PostgreSQL 16 w kontenerze, bez portów na zewnątrz, limit 512 MB RAM |
| `migracje` | `prisma migrate deploy` przy każdym starcie, potem się kończy; ten sam obraz służy do seeda i tworzenia kont |
| `aplikacja` | Next.js (`node server.js`), limit 768 MB RAM, port `127.0.0.1:${PORT_APLIKACJI}` |
| `cron` | co minutę `/api/cron/kolejka` (wysyłki, czas reakcji i termin 48 h połączeń pomostowych, RODO, przeglądy, wnioski, pytania „Czy instalator był?”, retencja nagrań); co godzinę `/api/cron/kontrole` (zadania kontrolne + alerty); co 6 h `/api/cron/oferty` (feedy sklepów „Gdzie kupić” z adresem) |
| `monitor` | co minutę `/api/zdrowie`; po 3 błędach z rzędu alert (`deploy/monitor.sh`) |
| `kopie` | raz na dobę kopia bazy i plików do `deploy/kopie/` (`deploy/kopia.sh`), rotacja `KOPIE_DNI` |

Skrypty w `deploy/`:

| Skrypt | Kiedy |
| --- | --- |
| `pierwsze-uruchomienie.sh` | jednorazowo na stagingu – tworzy `.env` z losowymi sekretami, buduje, wgrywa dane startowe |
| `nginx-staging.sh` | jednorazowo – vhost stagingu z hasłem i certyfikatem |
| `nginx-produkcja.sh` | jednorazowo – vhost produkcji `piecomat.pl` + `www` i certyfikat |
| `wdroz.sh [gałąź]` | każda aktualizacja |
| `wycofaj.sh <commit>` | powrót do poprzedniej wersji |
| `test-odtworzenia.sh [plik]` | test kopii (cron hosta raz w tygodniu albo ręcznie) |
| `monitor.sh` | działa w usłudze `monitor`; można też dodać do crona hosta |
| `kopia.sh` | działa w usłudze `kopie` (nie uruchamiasz ręcznie) |

Wszystkie skrypty nginx przed przeładowaniem robią `nginx -t`, a przy błędzie usuwają tylko własny plik Piecomatu.

---

## 2. Staging – pierwsze uruchomienie

Wymagania: Docker z `docker compose`, ok. 2 GB wolnego RAM-u, rekord A `staging.piecomat.pl` → IP serwera, nginx i certbot (już są na serwerze).

```bash
sudo git clone https://github.com/jakubbuz-code/piecomat.git /opt/piecomat   # albo deploy key tylko do odczytu
sudo chown -R "$USER" /opt/piecomat
cd /opt/piecomat && git checkout <gałąź-stagingu>
bash deploy/pierwsze-uruchomienie.sh
bash deploy/nginx-staging.sh
```

Pierwsze konto admina (hasło wpisujesz niewidocznie, nie trafia do historii poleceń):

```bash
cd /opt/piecomat/deploy
read -s KONTO_HASLO && export KONTO_HASLO
sudo -E docker compose run --rm -e KONTO_HASLO migracje npm run konto:utworz -- --email admin@twojafirma.pl --rola admin
unset KONTO_HASLO
```

Hasło do stagingu (basic auth, użytkownik `piecomat`): `sudo cat /opt/piecomat/deploy/.haslo-staging`.

---

## 3. Produkcja – osobny katalog, baza i vhost

Produkcja to **osobna kopia repozytorium** z osobnym `deploy/.env`. Dzięki `COMPOSE_PROJECT_NAME=piecomat-prod` ma własne kontenery,
własną bazę (wolumen `piecomat-prod_baza`), własne pliki, sieć i obrazy – aktualizacja stagingu nie dotyka produkcji i odwrotnie.

```bash
sudo git clone https://github.com/jakubbuz-code/piecomat.git /opt/piecomat-prod
sudo chown -R "$USER" /opt/piecomat-prod
cd /opt/piecomat-prod && git checkout main
cd deploy && (umask 077 && cp .env.przyklad .env) && chmod 600 .env
# Sekrety dopisywane przez printf (polecenie wbudowane powłoki) w podpowłoce z umask 077 – nie trafiają do argumentów
# procesów (ps), na ekran ani do historii; sed usuwa tylko puste wpisy z wzoru.
sed -i -E '/^(POSTGRES_PASSWORD|SESSION_SECRET|SECRETS_KEY|CRON_SECRET)=/d' .env
(umask 077; for z in POSTGRES_PASSWORD SESSION_SECRET SECRETS_KEY CRON_SECRET; do printf '%s=%s\n' "$z" "$(openssl rand -hex 32)" >> .env; done)
sed -i -e 's|^COMPOSE_PROJECT_NAME=.*|COMPOSE_PROJECT_NAME=piecomat-prod|' \
       -e 's|^PORT_APLIKACJI=.*|PORT_APLIKACJI=3101|' \
       -e 's|^SRODOWISKO=.*|SRODOWISKO=produkcja|' \
       -e 's|^DEMO_MODE=.*|DEMO_MODE=false|' \
       -e 's|^NOINDEX=.*|NOINDEX=false|' \
       -e 's|^ADRES_STRONY=.*|ADRES_STRONY=https://piecomat.pl|' .env
nano .env        # uzupełnij EMAIL_AWARYJNY, ewentualnie ALERT_WEBHOOK_URL
mkdir -p kopie/stan
sudo env WERSJA_COMMIT="$(git rev-parse --short HEAD)" docker compose up -d --build
sudo docker compose run --rm migracje npm run db:seed:produkcja   # tylko słowniki, bez danych demo
curl -s http://127.0.0.1:3101/api/zdrowie      # publicznie: {"ok":true,"stan":"ok"}
PORT_APLIKACJI=3101 bash nginx-produkcja.sh
```

Ważne:

- **Sekrety produkcji są inne niż stagingu** (generowane osobno powyżej). Nigdy nie kopiuj `.env` ze stagingu.
- **`NOINDEX=false` tylko na produkcji.** Na stagingu zawsze `true` (dodatkowo nginx stagingu wysyła `X-Robots-Tag: noindex`).
- **`DEMO_MODE=false` na produkcji**: brak kont demo, brak paska „demo”, sekrety wymagane (aplikacja nie wystartuje bez `SESSION_SECRET` i `SECRETS_KEY`).
- **Dane startowe (seed)** – dwa skrypty:
  - `npm run db:seed:produkcja` (`prisma/seed-produkcja.ts`) – **na produkcji**. Wgrywa tylko słowniki i struktury konieczne do działania:
    województwa, kategorie i definicje atrybutów, producentów i produkty z listy startowej (same nazwy, parametry „do weryfikacji”, bez cen),
    pozycje prac **bez stawek**, pustą regułę dotacji v1 („do uzupełnienia”) i kategorie ofert dodatkowych (wyłączone, bez partnera).
    Żadnych rekordów `demo = true`, stawek, cen, instalatorów, schematów, współczynników ani kont. Idempotentny – można go uruchomić ponownie
    (istniejące rekordy zostają bez zmian). Treści prawne v1 (zgody, regulamin sprzedaży) są w kodzie jako szkice do akceptacji prawnika.
  - `npm run db:seed` (`prisma/seed.ts`) – **tylko staging/demo** (`DEMO_MODE=true`): te same słowniki plus dane pokazowe
    (produkty DemoTherm, instalatorzy, przydziały i stawki demo, współczynniki i schematy pokazowe). Nie uruchamiaj go na produkcji.
  - `deploy/pierwsze-uruchomienie.sh` wybiera skrypt sam: `DEMO_MODE=true` w `deploy/.env` → `db:seed`, w przeciwnym razie `db:seed:produkcja`.
    Ręcznie na produkcji: `sudo docker compose run --rm migracje npm run db:seed:produkcja`.
- Konto admina produkcji tworzysz jak w sekcji 2, z katalogu `/opt/piecomat-prod/deploy`. Admin i nadzór muszą skonfigurować 2FA przy pierwszym logowaniu.

---

## 4. Zmienne środowiskowe

Plik `deploy/.env` (wzór: `deploy/.env.przyklad`). Wartości sekretów nigdy nie trafiają do repozytorium ani do czatu.

### Docker Compose i serwer

| Zmienna | Wymagana | Opis |
| --- | --- | --- |
| `COMPOSE_PROJECT_NAME` | tak | Nazwa projektu: `piecomat` (staging) / `piecomat-prod` (produkcja). Rozdziela kontenery, wolumeny baz, sieci i obrazy. |
| `POSTGRES_PASSWORD` | tak | Hasło bazy w kontenerze (sekret). Z niego compose składa `DATABASE_URL`. |
| `PORT_APLIKACJI` | tak | Port na `127.0.0.1`, pod który kieruje nginx (staging 3100, produkcja 3101). |
| `KOPIE_DNI` | nie (14) | Rotacja kopii w `deploy/kopie`: po ilu dniach usuwać. |
| `WERSJA_COMMIT` | ustawia `wdroz.sh` | Skrót commita wbudowany w obraz (widoczny w `/api/zdrowie` i `/panel/system`). Nie wpisuj do `.env`. |

### Aplikacja

| Zmienna | Wymagana | Opis |
| --- | --- | --- |
| `DATABASE_URL` | ustawia compose | Adres bazy (lokalnie w `.env` projektu; w Dockerze składany z `POSTGRES_PASSWORD`). |
| `SESSION_SECRET` | tak (produkcja) | Podpis sesji, tokenów strefy klienta i linków do plików (min. 32 znaki, sekret). |
| `SECRETS_KEY` | tak (produkcja) | Szyfrowanie sekretów w bazie (2FA, klucze webhooków; min. 32 znaki, sekret). **Zmiana = utrata dostępu do zaszyfrowanych danych.** |
| `CRON_SECRET` | tak | Autoryzacja `/api/cron/*` (kolejka, kontrole, alert; min. 16 znaków, sekret). |
| `DEMO_MODE` | tak | `true` = dane i konta pokazowe, pasek „demo” (staging); `false` = produkcja. |
| `NOINDEX` | tak | `true` = serwis nieindeksowany (robots.txt, meta noindex, pusta sitemap). Staging `true`, produkcja `false`. |
| `SRODOWISKO` | nie | Nazwa w alertach i `/panel/system` (`staging` / `produkcja`). |
| `ADRES_STRONY` | tak | Adres w linkach e-mail (aktywacja konta, zdjęcia, strefa klienta). |
| `EMAIL_DOSTAWCA` | nie | `atrapa` – jedyny dostępny adapter (wiadomości trafiają do skrzynki nadawczej w panelu). Dostawca do wyboru. |
| `EMAIL_AWARYJNY` | zalecana | Adres nadzoru: zapytania bez instalatora, awarie wysyłek, domyślny adres alertów monitoringu. |
| `PLATNOSCI_TRYB` | nie | Pusty = doładowania portfela tylko w trybie demo; `test` = atrapa operatora płatności poza trybem demo. |
| `VOIP_OPERATOR` | nie | `atrapa` – operator telefonii centralki do wyboru. |
| `PORADNIK_PDF` | nie | Ścieżka do pliku PDF poradnika wysyłanego e-mailem. Brak = e-mail z adnotacją „do uzupełnienia”. |
| `ALERT_WEBHOOK_URL` | nie | Webhook alertów (Slack/Discord/Teams…). Pusty = alerty tylko e-mailem (atrapa, dopóki brak dostawcy). |
| `ZUM_ZRODLO` | nie | Źródło listy ZUM dla kontroli. Dziś brak adaptera – zostaw puste (źródło do wskazania przez właściciela). |
| `KATALOG_PLIKOW` | ustawia compose | Katalog zdjęć i dokumentów (`/dane/pliki` w wolumenie `pliki`). |
| `KATALOG_STANU_KOPII` | ustawia compose | Katalog plików stanu kopii i testu odtworzenia (`/kopie-stan`, tylko do odczytu). |
| `ALLOW_PRIVATE_WEBHOOKS` | nie | Tylko lokalnie/dev: zezwala na webhooki i linki do adresów prywatnych. **Na serwerze nie ustawiaj.** |
| `OPERATOR_POLACZEN` | nie | Operator telefonii połączeń pomostowych; `atrapa` (domyślnie – nic nie dzwoni). |
| `OPERATOR_POLACZEN_SEKRET` | nie | Sekret podpisu webhooków operatora (`/api/centralka/webhook`, `/api/centralka/przychodzace`), min. 16 znaków; ma pierwszeństwo przed sekretem z panelu centralki. |
| `NUMER_PIECOMATU` | nie | Jeden numer Piecomatu wyświetlany klientom. Pusty = „do weryfikacji”, poza demo „Zadzwoń do klienta” nieaktywne. |

### Tylko lokalnie / narzędzia

| Zmienna | Opis |
| --- | --- |
| `KONTO_HASLO` | Hasło dla `npm run konto:utworz` (tylko na czas polecenia, potem `unset`). |
| `POMIN_TESTY_BAZY` | `1` = pomija testy na bazie danych (`npm test`). |
| `NODE_ENV` | Ustawia obraz Docker (`production`). |

---

## 5. Sekrety

- Sekrety są tylko w `deploy/.env` na serwerze (`chmod 600`), osobno dla stagingu i produkcji. Nie ma ich w repozytorium, obrazie Docker ani w logach.
- Generowanie: `openssl rand -hex 32` (znaki 0-9a-f – bez cudzysłowów, bezpieczne w konfiguracji curl). Skrypty wpisują je do pliku bez wyświetlania:
  `printf` w podpowłoce z `umask 077` dopisuje `NAZWA=wartość` do `.env` (nie `sed -i "s|…$(openssl …)|"` – wartość byłaby w argumentach procesu `sed`).
- Sekrety nie trafiają do argumentów procesów: `cron`, `monitor.sh` i `wycofaj.sh` przekazują nagłówek `Authorization` do curl
  przez stdin (`curl -K -`), a nie `-H "Authorization: Bearer …"`.
- Kontenery `cron` i `monitor` dostają tylko potrzebne zmienne (`environment` w compose: `CRON_SECRET`, a monitor także
  `ALERT_WEBHOOK_URL`, `SRODOWISKO`, `PROG_BLEDOW`), nie cały `deploy/.env` (hasło bazy, `SESSION_SECRET`, `SECRETS_KEY`).
- Sekrety: `POSTGRES_PASSWORD`, `SESSION_SECRET`, `SECRETS_KEY`, `CRON_SECRET`, adres `ALERT_WEBHOOK_URL` (kto go zna, może wysyłać wiadomości), hasło basic auth stagingu (`deploy/.haslo-staging`, `/etc/nginx/piecomat-staging.htpasswd`), przyszłe klucze dostawców (SMS, e-mail, płatności, VoIP, KSeF, CRM).
- Wymiana sekretu: edytuj `.env`, potem `sudo docker compose up -d` (restart aplikacji). Wyjątki:
  - `SESSION_SECRET` – wszyscy zostaną wylogowani, linki do stref klienta i plików przestaną działać;
  - `SECRETS_KEY` – **nie zmieniaj** bez migracji zaszyfrowanych danych (2FA trzeba by skonfigurować od nowa);
  - `POSTGRES_PASSWORD` – trzeba też zmienić hasło w bazie (`ALTER USER piecomat PASSWORD …`) – najpierw zapytaj.
- Kopie w `deploy/kopie` zawierają dane osobowe: pliki mają prawa tylko dla właściciela (root). Kopiując je poza serwer, szyfruj (np. `gpg -c`).

---

## 6. Aktualizacja

```bash
cd /opt/piecomat && ./deploy/wdroz.sh                 # staging (bieżąca gałąź)
cd /opt/piecomat-prod && ./deploy/wdroz.sh main       # produkcja
```

`wdroz.sh` po kolei:

1. robi **kopię bazy przed wdrożeniem** (`deploy/kopie/przed-wdrozeniem-RRRR-MM-DD-GGMM-<commit>.dump`) – zrzut trafia
   najpierw do pliku `.tmp` tworzonego z `umask 077` (prawa 600 od początku), nazwa docelowa dopiero po udanym `pg_dump`;
   błąd kopii przerywa wdrożenie (niepełny plik jest usuwany),
2. pobiera kod (`git pull --ff-only`),
3. buduje obrazy z wersją = skrót commita i oznacza je etykietą `<projekt>-aplikacja:<commit>` (do wycofania),
4. uruchamia migracje (usługa `migracje`) i restartuje aplikację,
5. czeka, aż `/api/zdrowie` odpowie, i wypisuje polecenie wycofania do poprzedniej wersji.

Zostawia obrazy 5 ostatnich wersji. Produkcję aktualizuj dopiero po sprawdzeniu tej samej wersji na stagingu.

---

## 7. Wycofanie wersji (rollback)

```bash
cd /opt/piecomat-prod
./deploy/wycofaj.sh              # lista wersji (obrazów) dostępnych do wycofania
./deploy/wycofaj.sh 3f2a1bc      # powrót aplikacji do obrazu z commita 3f2a1bc
```

- Wycofanie przełącza **tylko kontener aplikacji** na poprzedni obraz, bez przebudowy i **bez migracji**.
- Migracje są pisane jako dodające (nowe tabele i kolumny), więc starsza wersja działa na nowszym schemacie bazy.
- Jeśli wdrożona wersja zawierała migrację usuwającą lub zmieniającą dane, a trzeba wrócić do stanu sprzed niej – odtwórz bazę z kopii
  `przed-wdrozeniem-…dump` (sekcja 9, „Odtworzenie produkcyjne”). To operacja z utratą danych od momentu kopii – najpierw decyzja właściciela.
- Po wycofaniu kod w katalogu dalej wskazuje nowszy commit; kolejne `wdroz.sh` zbuduje najnowszą wersję gałęzi (po poprawce).
- Gdy obrazu już nie ma (starszy niż 5 wersji): `git checkout <commit>` i `sudo env WERSJA_COMMIT=<commit> docker compose up -d --build aplikacja`.

---

## 8. Migracje bazy

- Migracje są w `prisma/migrations/` (nazwy z datą, np. `20261208300000_kontrole_monitoring`). Uruchamia je usługa `migracje`
  (`prisma migrate deploy`) przy każdym `docker compose up` – przed startem aplikacji; błąd migracji zatrzymuje start aplikacji.
- Ręcznie: `sudo docker compose run --rm migracje` (stan: `sudo docker compose run --rm migracje npx prisma migrate status`).
- Nigdy na serwerze: `prisma migrate reset`, `prisma migrate dev`, `prisma db push` (kasują lub zmieniają schemat poza historią migracji).
- Zasady pisania migracji: dodające (nowe kolumny opcjonalne albo z wartością domyślną); usuwanie kolumn – dopiero w kolejnym wydaniu,
  gdy kod ich już nie używa. Przed wdrożeniem migracji na produkcję – przetestuj ją na stagingu na kopii danych produkcyjnych (bez wysyłek!).
- Kopia przed migracją powstaje automatycznie w `wdroz.sh`.

---

## 9. Kopie zapasowe i test odtworzenia

### Kopia codzienna

Usługa `kopie` raz na dobę uruchamia `deploy/kopia.sh`:

- `deploy/kopie/piecomat-RRRR-MM-DD.dump` – baza (`pg_dump -Fc`, zapis przez plik tymczasowy – niepełny plik nigdy nie udaje kopii),
- `deploy/kopie/pliki-RRRR-MM-DD.tar.gz` – zdjęcia i dokumenty (wolumen `pliki`),
- `deploy/kopie/stan/ostatnia-kopia.json` – kiedy, jaki plik, rozmiar (widoczne w `/panel/system`; alert, gdy kopia starsza niż próg z panelu),
- rotacja: pliki (także `przed-wdrozeniem-*`) starsze niż `KOPIE_DNI` dni są usuwane.

Kopia doraźna: `sudo docker compose restart kopie` (robi kopię od razu po starcie).

**Kopie leżą na tym samym serwerze.** Do zrobienia przez właściciela: wybór miejsca poza serwerem (np. netcup Storage Space, inny serwer, S3)
i codzienne kopiowanie zaszyfrowanych plików (np. `rclone` albo `rsync` + `gpg`). Bez tego awaria dysku = utrata danych.

### Test odtworzenia

```bash
cd /opt/piecomat && bash deploy/test-odtworzenia.sh                    # najnowsza kopia
bash deploy/test-odtworzenia.sh deploy/kopie/piecomat-2026-12-01.dump  # wskazana kopia
```

Skrypt:

1. uruchamia **jednorazowy kontener** `postgres:16-alpine` o nazwie `piecomat-test-odtworzenia-<pid>` **bez sieci (`--network none`), bez portów i bez wolumenów**
   – nie łączy się z działającą bazą Piecomatu ani z PostgreSQL-em na hoście (taxi),
2. odtwarza kopię (`pg_restore --exit-on-error`),
3. sprawdza: liczbę tabel (min. `MIN_TABEL`, domyślnie 10), zastosowane migracje, obecność kluczowych tabel, liczbę wierszy w każdej tabeli;
   informacyjnie porównuje liczbę tabel z działającą bazą (tylko odczyt),
4. sprawdza spójność najnowszego archiwum plików (`tar -t`, bez rozpakowywania),
5. zapisuje wynik do `deploy/kopie/stan/test-odtworzenia.json` (widoczny w `/panel/system`, alert przy błędzie lub zbyt starym teście),
6. **zawsze usuwa kontener testowy** (także przy błędzie).

Automatycznie raz w tygodniu (cron hosta):

```bash
echo '30 4 * * 0 root /opt/piecomat/deploy/test-odtworzenia.sh >> /var/log/piecomat-test-odtworzenia.log 2>&1' | sudo tee /etc/cron.d/piecomat-test-odtworzenia
echo '45 4 * * 0 root /opt/piecomat-prod/deploy/test-odtworzenia.sh >> /var/log/piecomat-prod-test-odtworzenia.log 2>&1' | sudo tee /etc/cron.d/piecomat-prod-test-odtworzenia
```

### Odtworzenie produkcyjne (awaria)

Tylko po decyzji właściciela – nadpisuje bazę danymi z kopii.

```bash
cd /opt/piecomat-prod/deploy
sudo docker compose stop aplikacja cron monitor
sudo docker compose exec -T baza dropdb -U piecomat piecomat
sudo docker compose exec -T baza createdb -U piecomat piecomat
sudo cat kopie/piecomat-RRRR-MM-DD.dump | sudo docker compose exec -T baza pg_restore -U piecomat -d piecomat --no-owner --exit-on-error
sudo docker compose up -d
```

Pliki (zdjęcia, certyfikaty) do wolumenu:

```bash
sudo docker compose run --rm -v "$PWD/kopie:/kopie:ro" --entrypoint sh aplikacja -c 'tar -xzf /kopie/pliki-RRRR-MM-DD.tar.gz -C /dane/pliki'
```

---

## 10. Monitoring, alerty i logi błędów

### `/api/zdrowie`

Sprawdzenie dla Docker HEALTHCHECK i monitora. Publicznie zwraca tylko `ok` i `stan`:

```json
{ "ok": true, "stan": "ok" }
```

Szczegóły (wersja, czas pracy, baza, kolejka) – tylko z nagłówkiem `Authorization: Bearer $CRON_SECRET` (sekret przez stdin, nie w argumentach):

```bash
set -a; . deploy/.env; set +a
printf 'header = "Authorization: Bearer %s"\n' "$CRON_SECRET" | curl -s -K - http://127.0.0.1:3101/api/zdrowie
# { "ok": true, "stan": "ok", "baza": "ok", "kolejka": { "zalegle": 0, "najstarszaMin": null }, "wersja": "3f2a1bc", "czasPracySek": 5231, "czas": "…" }
```

Te same informacje są w `/panel/system` (po zalogowaniu).

- `503` tylko, gdy baza nie działa (`stan: "awaria"`);
- `stan: "uwaga"` – wysyłki czekają w kolejce dłużej niż próg z panelu (kod 200, alert wysyła aplikacja).

### Monitor dostępności

Usługa `monitor` co minutę sprawdza `/api/zdrowie`. Po 3 nieudanych sprawdzeniach z rzędu wysyła alert, po powrocie – „przywrócono”:

1. najpierw przez aplikację (`/api/cron/alert` → adapter e-mail + webhook),
2. gdy aplikacja nie odpowiada – bezpośrednio na `ALERT_WEBHOOK_URL`.

Usługa `monitor` padnie razem z Dockerem, więc warto dodać ten sam skrypt do crona hosta (port stagingu 3100 / produkcji 3101):

```bash
sudo tee /etc/cron.d/piecomat-monitor > /dev/null <<'EOF'
* * * * * root set -a; . /opt/piecomat-prod/deploy/.env; set +a; URL_ZDROWIA=http://127.0.0.1:3101/api/zdrowie PLIK_STANU=/var/tmp/piecomat-prod-monitor.stan /opt/piecomat-prod/deploy/monitor.sh 2>> /var/log/piecomat-monitor.log
EOF
```

### Alerty aplikacji (co godzinę)

`/api/cron/kontrole` ocenia stan i wysyła alerty (e-mail na adres z `/panel/system` albo `EMAIL_AWARYJNY`, oraz webhook):

- baza nie odpowiada, kolejka wysyłek zalega,
- kopia bazy starsza niż próg (domyślnie 26 h) lub brak informacji o kopii,
- test odtworzenia nieudany, nieuruchomiony albo starszy niż próg (domyślnie 8 dni),
- błędy serwera w ostatniej godzinie.

Trwający alert jest ponawiany co `alertPonowienieGodz` (domyślnie 6 h); po ustąpieniu – jedna wiadomość „Ustąpiło”.
Dopóki dostawca e-mail nie jest wybrany, e-maile alertów lądują w skrzynce nadawczej (`/panel/emaile`) – **ustaw `ALERT_WEBHOOK_URL`, żeby alerty realnie docierały.**

### Logi błędów

- Błędy serwera są logowane jako jedna linia JSON na stdout: `czas`, `poziom`, `zdarzenie`, `idZadania`, `trasa` (wzorzec, np. `/strefa-klienta/[token]`, bez wartości), `metoda`, `rodzaj`, `komunikat` (oczyszczony z e-maili, telefonów, tokenów, IP i parametrów adresu), `skrot` (digest widoczny na stronie błędu), `wersja`.
- `idZadania` pochodzi z nagłówka `X-Request-Id`, który nginx ustawia na `$request_id` (vhosty z `nginx-staging.sh` / `nginx-produkcja.sh`).
  Vhost stagingu założony przed tą zmianą: uruchom ponownie `bash deploy/nginx-staging.sh` albo dopisz `proxy_set_header X-Request-Id $request_id;`.
- Podgląd: `sudo docker compose logs --since 1h aplikacja | grep blad_serwera`, w panelu: `/panel/system` (ostatnie 30 błędów; wpisy starsze niż 30 dni są usuwane).
- Logi Dockera rosną – zalecane ograniczenie w `/etc/docker/daemon.json` (`"log-opts": {"max-size": "20m", "max-file": "5"}`) – **zmiana dotyczy całego Dockera na serwerze; tylko po uzgodnieniu.**

### `/panel/system` (admin)

Wersja (commit), środowisko, czas pracy, tryb demo/NOINDEX, ostatnia kopia, ostatni test odtworzenia, kolejka, trwające alerty,
ostatnie błędy serwera, stan zadań kontrolnych, ustawienia kontroli i progów alertów, przycisk „Uruchom kontrole teraz”.

---

## 11. Zadania kontrolne (linki, ceny, ZUM)

Uruchamiane co godzinę przez usługę `cron` (`/api/cron/kontrole`). Wyniki trafiają na listę **„Do weryfikacji”** (`/panel/do-weryfikacji`,
sekcja „Wyniki zadań kontrolnych”). Kontrola **nigdy nie zmienia** danych produktu – nadzór poprawia kartę i klika „Rozpatrzone”.
Rozpatrzona uwaga wraca tylko, gdy zmieni się wykryty stan (np. inny kod HTTP, nowsza cena znów się zestarzeje).

| Kontrola | Ustawienie w `/panel/system` | Działanie |
| --- | --- | --- |
| Linki do dokumentów producentów | co ile dni (domyślnie 7; puste = wyłączone), limit czasu, linków na przebieg | `HEAD`, a gdy serwer go nie obsługuje – `GET` (bez pobierania treści). Dokumenty, źródła produktów, wymagania kominowe, źródła interwałów przeglądów. 404/410 – od razu do weryfikacji; inne błędy – po drugim nieudanym sprawdzeniu. Tylko adresy publiczne (http/https). |
| Wiek cen | „cena starsza niż N dni” (**domyślnie puste = nie sprawdzaj**) | Najnowsza cena produktu starsza niż próg → do weryfikacji. Próg ustala właściciel. |
| Lista ZUM | włącznik + co ile dni | Porównuje status ZUM w karcie z listą ze źródła. **Źródło do wskazania przez właściciela** – do tego czasu atrapa, kontrola jest pomijana. |

---

## 12. Checklista przed startem publicznym

Rzeczy czekające na właściciela (bez nich produkcja działa na atrapach albo z „wycena po kontakcie”):

**Dostawcy (dziś atrapy za adapterami)**
- [ ] SMS (kody weryfikacyjne przy podwyższonym ryzyku) – wybór dostawcy, umowa, klucze.
- [ ] E-mail (SMTP/API) – wybór dostawcy, domena nadawcy, SPF/DKIM/DMARC dla `piecomat.pl`; do tego czasu e-maile i alerty trafiają tylko do skrzynki w panelu.
- [ ] Operator VoIP centralki – wybór, numery pośredniczące.
- [ ] Operator płatności (portfel instalatora) – wybór, umowa, tryb produkcyjny.
- [ ] Partner finansowy (raty) – umowa, parametry i przykład reprezentatywny od partnera.
- [ ] KSeF – dostęp produkcyjny, sposób fakturowania doładowań (do potwierdzenia z księgową).
- [ ] CRM – dostęp do API docelowego CRM.

**Ceny, stawki, podatki**
- [ ] Stawka VAT i reguły marż (`/panel/ceny/marze`) – do potwierdzenia z księgową.
- [ ] Ceny zapytań dla instalatorów (portfel) i cennik kampanii reklamowych.
- [ ] Cenniki hurtowni (Hydro-Term, Hydrobud) i ceny rynkowe; próg „wiekowej ceny” w `/panel/system`.
- [ ] Cenniki prac regionalne i instalatorów; reguły dotacji Czyste Powietrze z dokumentów NFOŚiGW; reguły antysmogowe.

**Dane techniczne**
- [ ] Dane producentów: karty techniczne, DTR, wymagania kominowe ze źródłem (url, strona, data), statusy licencji zdjęć i schematów.
- [ ] Zatwierdzenie współczynników doboru i schematów producentów przez nadzór techniczny (osoby do wskazania).
- [ ] Źródło listy ZUM dla kontroli okresowej.
- [ ] Na produkcji uruchomiony `npm run db:seed:produkcja` (nie `db:seed`); w bazie brak rekordów `demo = true`.

**Prawo i RODO**
- [ ] Treści prawne: regulamin, polityka prywatności, polityka cookies, klauzule zgód, informacje dla instalatorów – akceptacja prawnika.
- [ ] Inspektor ochrony danych (lub decyzja, że nie jest wymagany) i dane administratora.
- [ ] Okresy przechowywania danych (`/panel/rodo`) – puste = dane nie są usuwane automatycznie.
- [ ] Umowy powierzenia z dostawcami (hosting, e-mail, SMS, VoIP, CRM).

**Technika i bezpieczeństwo**
- [ ] `DEMO_MODE=false`, `NOINDEX=false`, `SRODOWISKO=produkcja`, sekrety produkcji wygenerowane osobno.
- [ ] Konta admina i nadzoru z 2FA; brak kont demo.
- [ ] `EMAIL_AWARYJNY` i `ALERT_WEBHOOK_URL` ustawione; próbny alert (`sudo docker compose stop aplikacja` na stagingu → alert po ~3 min → `start`).
- [ ] Kopia poza serwerem (miejsce i harmonogram); cron testu odtworzenia; pierwszy udany test widoczny w `/panel/system`.
- [ ] Monitor w cronie hosta (sekcja 10).
- [ ] Certyfikat dla `piecomat.pl` i `www.piecomat.pl`; przekierowanie `www`; `robots.txt` i sitemap bez blokady.
- [ ] Plik poradnika PDF (`PORADNIK_PDF`) – jeśli poradnik ma być wysyłany.
- [ ] Sprawdzenie, że aplikacja taxi działa po każdej zmianie (`systemctl is-active taxi-*`, `https://taxi.finergy.pl`).

## „Gdzie kupić” – oferty sklepów partnerskich

- Moduł afiliacyjny (linki partnerskie, przychód za przejście lub zakup) – **odrębny od leadów instalacyjnych**.
- Panel: `/panel/gdzie-kupic` (sklepy, kliknięcia, import feedu), `/panel/gdzie-kupic/dopasowania` (kolejka ręcznego dopasowania).
- Feedy: Ceneo XML, Google Merchant, CSV. Dopasowanie po EAN, potem po kodzie producenta, potem ręcznie. Oferta znika ze strony po `waznoscGodzin` bez aktualizacji (domyślnie 72 h, ustawienie sklepu) albo gdy zniknie z feedu.
- Przejście: `/idz/<id>` → link partnerski (szablon sklepu z `{url}`); kliknięcie zapisane w `KlikniecieOferty` bez IP i ciasteczek.
- Ceneo API: atrapa do czasu otrzymania klucza (`CENEO_KLUCZ_API`).
- Staging: oferty pokazowe (3 fikcyjne sklepy) – `sudo docker compose run --rm migracje npm run db:seed:oferty-demo` (działa tylko przy `DEMO_MODE=true`).

## Połączenia pomostowe instalator–klient

Moduł w panelu nadzoru `/panel/centralka` (domyślnie wyłączony). Instalator dzwoni z karty zapytania, operator łączy najpierw
instalatora, potem klienta (numer klienta zna tylko operator, klient widzi `NUMER_PIECOMATU`). Wynik: „Spotkanie umówione”
(e-maile do klienta i firmy, pełny lead do integracji, opłata wg trybu `trybRozliczeniaLeada`) albo „Kontakt stracony”
(min. prób w różnych porach albo powód po odebranej rozmowie) → kolejna firma, po limicie przekazań – kolejka konsultanta.

Webhooki operatora (podpis HMAC-SHA256 `X-Piecomat-Signature: t=…,v1=…`, tolerancja 5 min):
- `POST /api/centralka/webhook` – status: `{ idPolaczenia, status: DZWONI|ODEBRANE|NIEODEBRANE|ZAJETE|BLAD|ZAKONCZONE, kiedy, czasSekund?, nagranieUrl? }` (idempotentny),
- `POST /api/centralka/przychodzace` – klient oddzwania: `{ idPolaczenia, numerDzwoniacego, kiedy }` → `{ akcja: "polacz", numer, komunikatNagrywania, polaczenieId }` albo `{ akcja: "konsultant", powod }`.

Dane pokazowe: `npm run db:seed:polaczenia-demo` (tylko `DEMO_MODE=true`). Wartości domyślne (48 h, 3 próby co 2 h, 3 przekazania,
„za spotkanie”, pytanie 3 dni po spotkaniu, progi sprzeczności 1/2) – do potwierdzenia przez Kubę; okres przechowywania nagrań
– do ustalenia z IOD (pusty = bez automatycznego kasowania).
