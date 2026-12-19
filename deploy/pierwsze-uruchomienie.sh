#!/usr/bin/env bash
# Pierwsze uruchomienie Piecomatu na serwerze (po sklonowaniu repo do /opt/piecomat).
# Tworzy deploy/.env z losowymi sekretami (nie wypisuje ich), buduje i uruchamia kontenery,
# wgrywa dane startowe i sprawdza, czy aplikacja odpowiada. Nie dotyka innych aplikacji na serwerze.
# Uruchamiaj jako zwykły użytkownik z sudo: bash deploy/pierwsze-uruchomienie.sh
set -uo pipefail
cd "$(dirname "$0")"

krok() { echo; echo "== $*"; }
blad() { echo "BŁĄD: $*" >&2; exit 1; }

krok "1. Plik .env"
if [ -f .env ]; then
  echo "deploy/.env już istnieje – zostawiam bez zmian."
else
  umask 077
  {
    echo "POSTGRES_PASSWORD=$(openssl rand -hex 32)"
    echo "SESSION_SECRET=$(openssl rand -hex 32)"
    echo "SECRETS_KEY=$(openssl rand -hex 32)"
    echo "CRON_SECRET=$(openssl rand -hex 32)"
    echo "PORT_APLIKACJI=3100"
    echo "DEMO_MODE=true"
    echo "NOINDEX=true"
    echo "SRODOWISKO=staging"
    echo "KOPIE_DNI=14"
  } > .env
  chmod 600 .env
  echo "Utworzono deploy/.env z losowymi sekretami (nie są wyświetlane)."
fi
mkdir -p kopie/stan

krok "2. Budowa i uruchomienie kontenerów (kilka minut)"
sudo env WERSJA_COMMIT="$(git rev-parse --short HEAD 2>/dev/null || echo nieznana)" docker compose up -d --build < /dev/null || blad "docker compose up nie powiódł się – sprawdź: sudo docker compose logs"

# DEMO_MODE=true (staging) → seed z danymi pokazowymi; inaczej seed produkcyjny (tylko słowniki, bez danych demo).
TRYB_DEMO="$(grep -E '^DEMO_MODE=' .env | tail -n1 | cut -d= -f2- | tr -d '"'"'"'[:space:]')"
if [ "$TRYB_DEMO" = "true" ]; then
  krok "3. Dane startowe (demo: słowniki + dane pokazowe)"
  SKRYPT_SEEDA="db:seed"
else
  krok "3. Dane startowe (produkcja: tylko słowniki, bez danych demo)"
  SKRYPT_SEEDA="db:seed:produkcja"
fi
sudo docker compose run --rm -T migracje npm run "$SKRYPT_SEEDA" < /dev/null || blad "seed ($SKRYPT_SEEDA) nie powiódł się"

krok "4. Czy Piecomat odpowiada na 127.0.0.1:3100"
ok=0
for i in $(seq 1 30); do
  if curl -fsS http://127.0.0.1:3100/api/zdrowie > /dev/null 2>&1; then ok=1; break; fi
  sleep 2
done
[ "$ok" = 1 ] || blad "aplikacja nie odpowiada – sprawdź: sudo docker compose logs aplikacja"
echo "zdrowie: OK"
echo "strona główna: HTTP $(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3100/)"

krok "5. Stan serwera"
sudo docker compose ps --format 'table {{.Service}}\t{{.Status}}'
for u in taxi-api taxi-adresy taxi-sim taxi-trasy taxi-voice taxi-whisper-akcent; do
  echo "$u: $(systemctl is-active "$u")"
done
free -h

echo
echo "== KONIEC: Piecomat działa na 127.0.0.1:3100"
