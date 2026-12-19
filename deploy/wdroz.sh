#!/usr/bin/env bash
# Aktualizacja Piecomatu: kopia bazy przed wdrożeniem, pobranie kodu, budowa obrazów (z wersją = commit),
# migracje (usługa „migracje”), restart aplikacji, sprawdzenie /api/zdrowie.
# Obrazy dostają też etykietę z commitem (np. piecomat-aplikacja:3f2a1bc) – do wycofania wersji: deploy/wycofaj.sh <commit>.
# Użycie: ./deploy/wdroz.sh [gałąź]   (staging: bieżąca gałąź; produkcja: main)
set -euo pipefail
cd "$(dirname "$0")/.."
GALAZ="${1:-$(git rev-parse --abbrev-ref HEAD)}"
POPRZEDNI="$(git rev-parse --short HEAD)"

cd deploy
PROJEKT="$(grep -E '^COMPOSE_PROJECT_NAME=' .env | cut -d= -f2 || true)"; PROJEKT="${PROJEKT:-piecomat}"
PORT="$(grep -E '^PORT_APLIKACJI=' .env | cut -d= -f2 || true)"; PORT="${PORT:-3100}"

echo "== 1. Kopia bazy przed wdrożeniem (projekt $PROJEKT, wersja $POPRZEDNI)"
mkdir -p kopie/stan
if sudo docker compose ps --status running --services 2>/dev/null | grep -qx baza; then
  PLIK="kopie/przed-wdrozeniem-$(date +%F-%H%M)-$POPRZEDNI.dump"
  # Plik tymczasowy tworzony od razu z prawami 600 (umask 077 w podpowłoce sudo); nazwa docelowa dopiero po udanym zrzucie.
  # pipefail: błąd pg_dump przerywa wdrożenie, a niepełna kopia zostaje usunięta.
  if ! sudo docker compose exec -T baza pg_dump -U piecomat -d piecomat -Fc < /dev/null | sudo sh -c 'umask 077; cat > "$1"' sh "$PLIK.tmp"; then
    sudo rm -f "$PLIK.tmp"
    echo "Kopia bazy przed wdrożeniem nie powiodła się – przerywam (nic nie zmieniono)." >&2
    exit 1
  fi
  sudo mv "$PLIK.tmp" "$PLIK"
  echo "kopia: $PLIK ($(sudo stat -c %s "$PLIK") B)"
else
  echo "baza nie działa – pomijam kopię (pierwsze uruchomienie?)"
fi

echo "== 2. Kod z gałęzi $GALAZ"
cd ..
git fetch --prune origin
git checkout "$GALAZ"
git pull --ff-only origin "$GALAZ"
WERSJA="$(git rev-parse --short HEAD)"
cd deploy

echo "== 3. Budowa obrazów (wersja $WERSJA)"
sudo env WERSJA_COMMIT="$WERSJA" docker compose build < /dev/null
for o in aplikacja narzedzia; do sudo docker tag "$PROJEKT-$o:latest" "$PROJEKT-$o:$WERSJA"; done

echo "== 4. Migracje i restart"
sudo env WERSJA_COMMIT="$WERSJA" docker compose up -d < /dev/null
sudo docker compose ps

# Sprzątanie: zostaw obrazy 5 ostatnich wersji (do wycofania), starsze usuń.
for o in aplikacja narzedzia; do
  sudo docker images "$PROJEKT-$o" --format '{{.Tag}} {{.CreatedAt}}' | grep -v '^latest ' | sort -k2 -r | awk 'NR>5 {print $1}' \
    | while read -r tag; do sudo docker rmi "$PROJEKT-$o:$tag" > /dev/null 2>&1 || true; done
done

for _ in $(seq 1 60); do  # aplikacja startuje kilkanaście sekund – próby po cichu
  if curl -fs "http://127.0.0.1:${PORT}/api/zdrowie" > /dev/null 2>&1; then
    echo "Piecomat działa (gałąź $GALAZ, wersja $WERSJA, poprzednia $POPRZEDNI)."
    echo "Wycofanie w razie problemów: ./deploy/wycofaj.sh $POPRZEDNI"
    exit 0
  fi
  sleep 2
done
echo "Aplikacja nie odpowiada – sprawdź: sudo docker compose logs aplikacja; wycofanie: ./deploy/wycofaj.sh $POPRZEDNI" >&2
exit 1
