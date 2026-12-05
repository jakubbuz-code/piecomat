# Wdrożenie Piecomatu na własny serwer (Docker)

Piecomat działa jako osobny projekt Docker Compose (`name: piecomat`), więc nie koliduje z innymi aplikacjami na serwerze:

- własna sieć i własne kontenery (`piecomat-*`), baza PostgreSQL bez portu na zewnątrz,
- aplikacja nasłuchuje tylko na `127.0.0.1:${PORT_APLIKACJI}` (domyślnie 3100) – do internetu wystawia ją reverse proxy, które już działa na serwerze,
- kontener `cron` co minutę uruchamia kolejkę wysyłek, czas reakcji (15a) i retencję RODO,
- kontener `kopie` robi raz na dobę kopię bazy (`piecomat-*.dump`) i plików z wolumenu `pliki` (`pliki-*.tar.gz`) do `deploy/kopie/` (14 dni).

## Wymagania

Docker z wtyczką `docker compose`, ok. 2 GB wolnego RAM-u, domena z rekordem A na IP serwera (np. `staging.piecomat.pl`).

## Pierwsze uruchomienie

```bash
git clone git@github.com:jakubbuz-code/piecomat.git /opt/piecomat   # klucz tylko do odczytu (deploy key)
cd /opt/piecomat/deploy
cp .env.przyklad .env && chmod 600 .env
# uzupełnij .env: openssl rand -hex 32 dla każdego sekretu; PORT_APLIKACJI wolny na serwerze
docker compose up -d --build
docker compose run --rm migracje npm run db:seed            # dane startowe (staging)
docker compose ps && curl -s http://127.0.0.1:3100/api/zdrowie
```

Pierwsze konto admina (hasło tylko w zmiennej, nie w argumencie):

```bash
read -s KONTO_HASLO && export KONTO_HASLO
docker compose run --rm -e KONTO_HASLO migracje npm run konto:utworz -- --email admin@twojafirma.pl --rola admin
```

## Reverse proxy

Dopisz domenę do proxy, które już obsługuje porty 80/443 – przykłady w `nginx-piecomat.conf` i `Caddyfile.przyklad`. Nie zmieniaj konfiguracji innych aplikacji.

## Aktualizacja

```bash
cd /opt/piecomat && ./deploy/wdroz.sh            # git pull, budowa, migracje, restart
```

## Kopie zapasowe i odtworzenie

```bash
ls deploy/kopie/
# test odtworzenia do osobnej bazy:
docker compose exec baza createdb -U piecomat piecomat_test
docker compose exec -T baza pg_restore -U piecomat -d piecomat_test < deploy/kopie/piecomat-RRRR-MM-DD.dump
```

Pliki (zdjęcia, certyfikaty) odtworzysz do wolumenu:

```bash
docker compose run --rm -v "$PWD/kopie:/kopie:ro" --entrypoint sh aplikacja -c 'tar -xzf /kopie/pliki-RRRR-MM-DD.tar.gz -C /dane/pliki'
```

Kopie leżą na tym samym serwerze – skopiuj je też poza serwer (np. netcup Storage Space albo inny dysk).
