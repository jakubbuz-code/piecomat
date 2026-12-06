#!/bin/sh
# Monitor dostępności Piecomatu (POSIX sh – działa w kontenerze curlimages/curl i z crona hosta).
# Sprawdza /api/zdrowie; po PROG_BLEDOW nieudanych sprawdzeniach z rzędu wysyła alert, po powrocie – „przywrócono”.
# Alert: najpierw przez aplikację (POST /api/cron/alert → adapter e-mail + webhook), a gdy aplikacja nie odpowiada –
# bezpośrednio na ALERT_WEBHOOK_URL (opcjonalny). Zawsze też linia w logu (stderr).
#
# Zmienne: URL_ZDROWIA (domyślnie http://127.0.0.1:3100/api/zdrowie), URL_ALERTU (domyślnie …/api/cron/alert),
#          CRON_SECRET, ALERT_WEBHOOK_URL, PROG_BLEDOW (3), INTERWAL (sekundy; puste = jedno sprawdzenie, np. z crona),
#          PLIK_STANU (licznik między uruchomieniami z crona; domyślnie /tmp/piecomat-monitor.stan), SRODOWISKO.
# Przykład z crona hosta (co minutę): * * * * * piecomat /opt/piecomat/deploy/monitor.sh
set -u

URL_ZDROWIA="${URL_ZDROWIA:-http://127.0.0.1:3100/api/zdrowie}"
URL_ALERTU="${URL_ALERTU:-${URL_ZDROWIA%/api/zdrowie}/api/cron/alert}"
PROG_BLEDOW="${PROG_BLEDOW:-3}"
PLIK_STANU="${PLIK_STANU:-/tmp/piecomat-monitor.stan}"
SRODOWISKO="${SRODOWISKO:-}"

log() { echo "{\"czas\":\"$(date -u +%Y-%m-%dT%H:%M:%SZ)\",\"zdarzenie\":\"monitor\",\"tekst\":\"$1\"}" >&2; }

# Tekst alertu bez cudzysłowów i ukośników (bezpieczny w JSON).
json_tekst() { printf '%s' "$1" | tr -d '"\\' | tr '\n' ' '; }

alert() {
  tekst="Piecomat ${SRODOWISKO:+$SRODOWISKO }– $1"
  log "$tekst"
  t="$(json_tekst "$tekst")"
  if [ -n "${CRON_SECRET:-}" ] && curl -fsS -m 20 -X POST -H "Authorization: Bearer $CRON_SECRET" -H "Content-Type: application/json" \
       -d "{\"tekst\":\"$t\"}" "$URL_ALERTU" > /dev/null 2>&1; then
    return 0
  fi
  if [ -n "${ALERT_WEBHOOK_URL:-}" ]; then
    curl -fsS -m 20 -X POST -H "Content-Type: application/json" -d "{\"text\":\"$t\",\"content\":\"$t\"}" "$ALERT_WEBHOOK_URL" > /dev/null 2>&1 \
      || log "nie udało się wysłać alertu na webhook"
  else
    log "brak kanału alertu (aplikacja nie wysłała alertu, ALERT_WEBHOOK_URL pusty)"
  fi
}

BLEDY=0
ZGLOSZONO=0
[ -f "$PLIK_STANU" ] && read -r BLEDY ZGLOSZONO < "$PLIK_STANU" 2>/dev/null
case "$BLEDY" in ''|*[!0-9]*) BLEDY=0 ;; esac
case "$ZGLOSZONO" in 1) ;; *) ZGLOSZONO=0 ;; esac

sprawdz() {
  kod="$(curl -s -o /dev/null -m 15 -w '%{http_code}' "$URL_ZDROWIA" 2>/dev/null)"
  if [ "$kod" = "200" ]; then
    if [ "$ZGLOSZONO" = 1 ]; then alert "przywrócono: /api/zdrowie odpowiada poprawnie"; fi
    BLEDY=0; ZGLOSZONO=0
  else
    BLEDY=$((BLEDY + 1))
    if [ "$BLEDY" -ge "$PROG_BLEDOW" ] && [ "$ZGLOSZONO" = 0 ]; then
      alert "serwis niedostępny: /api/zdrowie zwraca ${kod:-brak odpowiedzi} (nieudane sprawdzenia z rzędu: $BLEDY)"
      ZGLOSZONO=1
    fi
  fi
  printf '%s %s\n' "$BLEDY" "$ZGLOSZONO" > "$PLIK_STANU" 2>/dev/null || true
}

if [ -n "${INTERWAL:-}" ]; then
  while true; do sprawdz; sleep "$INTERWAL"; done
else
  sprawdz
fi
