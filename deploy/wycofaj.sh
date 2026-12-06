#!/usr/bin/env bash
# Wycofanie Piecomatu do poprzedniej wersji (obrazu zbudowanego wcześniej przez deploy/wdroz.sh).
# Przełącza tylko kontener aplikacji na obraz z podanym commitem – BEZ migracji bazy (Prisma nie cofa migracji).
# Migracje piszemy jako dodające (nowe tabele/kolumny), więc stara wersja działa na nowszym schemacie.
# Jeśli migracja coś usunęła lub zmieniła – potrzebne odtworzenie bazy z kopii przed wdrożeniem (docs/wdrozenie.md).
# Użycie: ./deploy/wycofaj.sh <commit>      (lista dostępnych wersji: ./deploy/wycofaj.sh)
set -euo pipefail
cd "$(dirname "$0")"
PROJEKT="$(grep -E '^COMPOSE_PROJECT_NAME=' .env | cut -d= -f2 || true)"; PROJEKT="${PROJEKT:-piecomat}"
PORT="$(grep -E '^PORT_APLIKACJI=' .env | cut -d= -f2 || true)"; PORT="${PORT:-3100}"
CEL="${1:-}"

if [ -z "$CEL" ]; then
  echo "Dostępne wersje (obrazy $PROJEKT-aplikacja):"
  sudo docker images "$PROJEKT-aplikacja" --format '  {{.Tag}}\t{{.CreatedAt}}' | grep -v 'latest'
  echo "Użycie: ./deploy/wycofaj.sh <commit>"
  exit 1
fi
[[ "$CEL" =~ ^[0-9a-f]{7,40}$ ]] || { echo "BŁĄD: podaj skrót commita (np. 3f2a1bc)" >&2; exit 1; }
sudo docker image inspect "$PROJEKT-aplikacja:$CEL" > /dev/null 2>&1 || { echo "BŁĄD: brak obrazu $PROJEKT-aplikacja:$CEL (lista: ./deploy/wycofaj.sh)" >&2; exit 1; }

echo "== Wycofuję aplikację do wersji $CEL"
sudo docker tag "$PROJEKT-aplikacja:$CEL" "$PROJEKT-aplikacja:latest"
if sudo docker image inspect "$PROJEKT-narzedzia:$CEL" > /dev/null 2>&1; then
  sudo docker tag "$PROJEKT-narzedzia:$CEL" "$PROJEKT-narzedzia:latest"
fi
# --no-deps: bez uruchamiania usługi „migracje” (nie cofamy schematu bazy).
sudo docker compose up -d --no-build --no-deps aplikacja < /dev/null

for _ in $(seq 1 60); do
  if curl -fs "http://127.0.0.1:${PORT}/api/zdrowie" > /dev/null 2>&1; then
    # Wersja widoczna tylko z nagłówkiem CRON_SECRET; sekret przekazany curl przez stdin (-K -), nie w argumentach procesu.
    SEKRET="$(grep -E '^CRON_SECRET=' .env | cut -d= -f2- || true)"
    echo "Piecomat działa w wersji: $(printf 'header = "Authorization: Bearer %s"\n' "$SEKRET" | curl -fs -K - "http://127.0.0.1:${PORT}/api/zdrowie" | grep -o '"wersja":"[^"]*"' || echo "nieznana (brak CRON_SECRET?)")"
    echo "Uwaga: kod w /opt/... nadal wskazuje nowszy commit. Następne ./deploy/wdroz.sh zbuduje najnowszą wersję gałęzi."
    exit 0
  fi
  sleep 2
done
echo "Aplikacja nie odpowiada po wycofaniu – sprawdź: sudo docker compose logs aplikacja" >&2
exit 1
