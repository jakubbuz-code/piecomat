#!/usr/bin/env bash
# Aktualizacja Piecomatu: pobranie kodu, budowa obrazów, migracje (usługa „migracje”), restart aplikacji.
set -euo pipefail
cd "$(dirname "$0")/.."
GALAZ="${1:-$(git rev-parse --abbrev-ref HEAD)}"
git fetch --prune origin
git checkout "$GALAZ"
git pull --ff-only origin "$GALAZ"
cd deploy
sudo docker compose build < /dev/null
sudo docker compose up -d < /dev/null
sudo docker compose ps
PORT="$(grep -E '^PORT_APLIKACJI=' .env | cut -d= -f2)"
for i in $(seq 1 60); do  # aplikacja startuje kilkanaście sekund – próby po cichu
  if curl -fs "http://127.0.0.1:${PORT:-3100}/api/zdrowie" > /dev/null 2>&1; then echo "Piecomat działa (gałąź $GALAZ)."; exit 0; fi
  sleep 2
done
echo "Aplikacja nie odpowiada – sprawdź: sudo docker compose logs aplikacja" >&2
exit 1
