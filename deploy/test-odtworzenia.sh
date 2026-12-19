#!/usr/bin/env bash
# Test odtworzenia kopii zapasowej Piecomatu.
# Odtwarza najnowszą kopię bazy (piecomat-*.dump) do TYMCZASOWEJ bazy w osobnym, jednorazowym kontenerze
# (bez sieci, bez portów, bez wolumenów – nie dotyka działającej bazy Piecomatu ani PostgreSQL-a innych aplikacji na hoście),
# sprawdza liczbę tabel, migracje i wiersze, sprawdza spójność archiwum plików (tar -t), zapisuje wynik i sprząta.
# Wynik (bez danych osobowych) → deploy/kopie/stan/test-odtworzenia.json – widoczny w /panel/system, alert przy błędzie.
#
# Użycie:  bash deploy/test-odtworzenia.sh [plik.dump]
# Zmienne: KATALOG_KOPII (domyślnie deploy/kopie), MIN_TABEL (domyślnie 10), OBRAZ_POSTGRES (postgres:16-alpine).
# Cron hosta (raz w tygodniu, niedziela 4:30):  30 4 * * 0  root  /opt/piecomat/deploy/test-odtworzenia.sh >> /var/log/piecomat-test-odtworzenia.log 2>&1
set -euo pipefail
cd "$(dirname "$0")"

KATALOG="${KATALOG_KOPII:-$PWD/kopie}"
STAN="$KATALOG/stan"
MIN_TABEL="${MIN_TABEL:-10}"
OBRAZ="${OBRAZ_POSTGRES:-postgres:16-alpine}"
NAZWA="piecomat-test-odtworzenia-$$"
SUDO=""; [ "$(id -u)" -eq 0 ] || SUDO="sudo"
DOCKER="$SUDO docker"

PLIK="${1:-}"
WYNIK="blad"; KOMUNIKAT=""; TABELE="null"; WIERSZE="null"

zapisz_stan() {
  local kiedy plik_json kom plik_pole kom_pole
  kiedy="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  plik_json="${PLIK:+$(basename "$PLIK")}"
  kom="$(printf '%s' "$KOMUNIKAT" | tr -d '"\\' | tr '\n' ' ' | cut -c1-280)"
  plik_pole="null"; [ -z "$plik_json" ] || plik_pole="\"$plik_json\""
  kom_pole="null"; [ -z "$kom" ] || kom_pole="\"$kom\""
  $SUDO mkdir -p "$STAN"
  printf '{"kiedy":"%s","wynik":"%s","plik":%s,"tabele":%s,"wiersze":%s,"komunikat":%s}\n' \
    "$kiedy" "$WYNIK" "$plik_pole" "$TABELE" "$WIERSZE" "$kom_pole" \
    | $SUDO tee "$STAN/test-odtworzenia.json.tmp" > /dev/null
  $SUDO chmod 644 "$STAN/test-odtworzenia.json.tmp"
  $SUDO mv -f "$STAN/test-odtworzenia.json.tmp" "$STAN/test-odtworzenia.json"
}

sprzataj() {
  local kod=$?
  $DOCKER rm -f -v "$NAZWA" > /dev/null 2>&1 || true
  if [ "$WYNIK" != "ok" ]; then
    [ -n "$KOMUNIKAT" ] || KOMUNIKAT="przerwano (kod $kod)"
    zapisz_stan || true
    echo "TEST ODTWORZENIA NIEUDANY: $KOMUNIKAT" >&2
    exit 1
  fi
}
trap sprzataj EXIT

blad() { KOMUNIKAT="$*"; exit 1; }
psql_test() { $DOCKER exec "$NAZWA" psql -U postgres -d test_odtworzenia -v ON_ERROR_STOP=1 -tAq "$@"; }

echo "== 1. Wybór kopii"
if [ -z "$PLIK" ]; then
  # shellcheck disable=SC2012 # nazwy plików kopii są nasze (piecomat-RRRR-MM-DD.dump), bez spacji
  PLIK="$(ls -1t "$KATALOG"/piecomat-*.dump 2>/dev/null | head -n1 || true)"
fi
[ -n "$PLIK" ] || blad "brak kopii piecomat-*.dump w $KATALOG"
PLIK="$(cd "$(dirname "$PLIK")" && pwd)/$(basename "$PLIK")"
$SUDO test -s "$PLIK" || blad "plik kopii pusty albo niedostępny: $(basename "$PLIK")"
echo "kopia: $(basename "$PLIK") ($($SUDO stat -c %s "$PLIK") B, $($SUDO stat -c %y "$PLIK" | cut -d. -f1))"

echo "== 2. Tymczasowy kontener PostgreSQL ($NAZWA, bez sieci i portów)"
$DOCKER run -d --name "$NAZWA" --network none --memory 512m --label piecomat.test-odtworzenia=1 \
  -e POSTGRES_PASSWORD="$(openssl rand -hex 16)" -e POSTGRES_DB=test_odtworzenia \
  -v "$PLIK":/kopia.dump:ro "$OBRAZ" > /dev/null || blad "nie udało się uruchomić kontenera testowego"
gotowy=0
for _ in $(seq 1 90); do
  # Obraz postgres uruchamia serwer dwa razy (inicjalizacja, potem właściwy) – czekamy na koniec inicjalizacji.
  if $DOCKER logs "$NAZWA" 2>&1 | grep -q "PostgreSQL init process complete" \
     && $DOCKER exec "$NAZWA" pg_isready -U postgres -d test_odtworzenia > /dev/null 2>&1; then gotowy=1; break; fi
  sleep 1
done
[ "$gotowy" = 1 ] || blad "tymczasowa baza nie wystartowała w 90 s"

echo "== 3. Odtwarzanie (pg_restore)"
$DOCKER exec "$NAZWA" pg_restore -U postgres -d test_odtworzenia --no-owner --no-acl --exit-on-error /kopia.dump \
  || blad "pg_restore zgłosił błąd – kopia uszkodzona albo niezgodna"

echo "== 4. Sprawdzenie zawartości"
TABELE="$(psql_test -c "SELECT count(*) FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE'")"
[ "$TABELE" -ge "$MIN_TABEL" ] || blad "za mało tabel: $TABELE (oczekiwano co najmniej $MIN_TABEL)"
MIGRACJE="$(psql_test -c "SELECT count(*) FROM _prisma_migrations WHERE finished_at IS NOT NULL" 2>/dev/null || echo 0)"
[ "$MIGRACJE" -gt 0 ] || blad "brak zastosowanych migracji (_prisma_migrations)"
for t in Uzytkownik Produkt Zapytanie Konfiguracja; do
  [ "$(psql_test -c "SELECT to_regclass('public.\"$t\"') IS NOT NULL")" = "t" ] || blad "brak tabeli $t"
done
ZAPYTANIE_LICZNIKOW="$(psql_test -c "SELECT string_agg(format('SELECT %L, count(*) FROM public.%I', table_name, table_name), ' UNION ALL ' ORDER BY table_name) FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE'")"
LICZNIKI="$(psql_test -F ' ' -c "$ZAPYTANIE_LICZNIKOW")"
WIERSZE="$(echo "$LICZNIKI" | awk '{s+=$2} END {print s+0}')"
echo "tabel: $TABELE, migracji: $MIGRACJE, wierszy łącznie: $WIERSZE"
echo "$LICZNIKI" | awk '$2 > 0 {printf "  %-32s %s\n", $1, $2}'

# Porównanie z działającą bazą – tylko liczba tabel (odczyt), informacyjnie (różnica = migracja po wykonaniu kopii).
if TABELE_BAZY="$($SUDO docker compose exec -T baza psql -U piecomat -d piecomat -tAc "SELECT count(*) FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE'" 2>/dev/null < /dev/null)"; then
  if [ "$TABELE_BAZY" = "$TABELE" ]; then echo "liczba tabel zgodna z działającą bazą ($TABELE_BAZY)"
  else echo "UWAGA: działająca baza ma $TABELE_BAZY tabel, kopia $TABELE (migracja po wykonaniu kopii?)"; fi
fi

echo "== 5. Archiwum plików"
# shellcheck disable=SC2012
PLIKI="$(ls -1t "$KATALOG"/pliki-*.tar.gz 2>/dev/null | head -n1 || true)"
if [ -n "$PLIKI" ]; then
  $SUDO tar -tzf "$PLIKI" > /dev/null || blad "archiwum plików uszkodzone: $(basename "$PLIKI")"
  echo "archiwum $(basename "$PLIKI"): spójne ($($SUDO tar -tzf "$PLIKI" | grep -vc '/$' || true) plików)"
else
  echo "brak archiwum pliki-*.tar.gz (pomijam)"
fi

WYNIK="ok"; KOMUNIKAT="migracji: $MIGRACJE"
zapisz_stan
echo "== TEST ODTWORZENIA UDANY: $(basename "$PLIK") – tabel $TABELE, wierszy $WIERSZE. Kontener testowy usunięty."
