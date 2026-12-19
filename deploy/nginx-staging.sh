#!/usr/bin/env bash
# Staging Piecomatu w nginx: osobny plik vhosta, hasło (basic auth), certyfikat Let's Encrypt.
# Dodaje TYLKO /etc/nginx/sites-available/piecomat-staging (+ dowiązanie). Innych plików nginx nie zmienia.
# Przed każdym przeładowaniem nginx: nginx -t. Przy błędzie plik Piecomatu jest usuwany, a nginx zostaje bez zmian.
# Uruchamiaj jako użytkownik z sudo: bash deploy/nginx-staging.sh
set -uo pipefail

DOMENA="${DOMENA:-staging.piecomat.pl}"
PORT="${PORT_APLIKACJI:-3100}"
PLIK=/etc/nginx/sites-available/piecomat-staging
LINK=/etc/nginx/sites-enabled/piecomat-staging
HASLA=/etc/nginx/piecomat-staging.htpasswd
HASLO_DLA_KUBY=/opt/piecomat/deploy/.haslo-staging

krok() { echo; echo "== $*"; }
blad() { echo "BŁĄD: $*" >&2; exit 1; }
wycofaj() { sudo rm -f "$LINK" "$PLIK"; echo "Usunięto plik Piecomatu z nginx – konfiguracja nginx jak przed zmianą." >&2; }

krok "1. Sprawdzenia"
curl -fsS "http://127.0.0.1:${PORT}/api/zdrowie" > /dev/null || blad "Piecomat nie odpowiada na 127.0.0.1:${PORT}"
sudo nginx -t 2>/dev/null || blad "nginx -t zgłasza błąd jeszcze PRZED zmianami – nic nie ruszam"
command -v certbot > /dev/null || blad "brak certbota"
sudo certbot plugins 2>/dev/null | grep -q nginx || blad "brak wtyczki certbota dla nginx (python3-certbot-nginx)"
IP_DNS="$(getent ahostsv4 "$DOMENA" | awk 'NR==1{print $1}')"
echo "DNS ${DOMENA} -> ${IP_DNS:-brak}"
[ -n "$IP_DNS" ] || blad "rekord DNS ${DOMENA} jeszcze nie działa – spróbuj za kilkanaście minut"

krok "2. Hasło do stagingu (użytkownik: piecomat)"
if sudo test -f "$HASLA"; then
  echo "Plik haseł już istnieje – zostawiam."
else
  HASLO="$(openssl rand -base64 18 | tr -d '/+=' | cut -c1-16)"
  echo "piecomat:$(openssl passwd -apr1 "$HASLO")" | sudo tee "$HASLA" > /dev/null
  sudo chown root:www-data "$HASLA"; sudo chmod 640 "$HASLA"
  umask 077; printf '%s' "$HASLO" > "$HASLO_DLA_KUBY"; chmod 600 "$HASLO_DLA_KUBY"
  echo "Hasło zapisane na serwerze (nie jest wyświetlane)."
fi

krok "3. Plik vhosta ${PLIK}"
sudo tee "$PLIK" > /dev/null <<EOF
# Piecomat – staging. Plik zarządzany przez deploy/nginx-staging.sh (repo piecomat).
server {
    listen 80;
    listen [::]:80;
    server_name ${DOMENA};

    client_max_body_size 20m;
    add_header X-Robots-Tag "noindex, nofollow" always;

    auth_basic "Piecomat - wersja testowa";
    auth_basic_user_file ${HASLA};

    location / {
        proxy_pass http://127.0.0.1:${PORT};
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        # Identyfikator żądania w logach błędów aplikacji (JSON) – ten sam co w logu nginx, jeśli dodasz \$request_id do log_format.
        proxy_set_header X-Request-Id \$request_id;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";
    }

    # Cron wywołuje kontener wewnętrznie – z internetu niedostępny.
    location /api/cron/ { return 404; }
}
EOF
sudo ln -sf "$PLIK" "$LINK"
if ! sudo nginx -t; then wycofaj; blad "nginx -t odrzucił konfigurację"; fi
sudo systemctl reload nginx || { wycofaj; sudo nginx -t && sudo systemctl reload nginx; blad "reload nginx nie powiódł się"; }
echo "nginx przeładowany (HTTP)."

krok "4. Certyfikat HTTPS (Let's Encrypt)"
if sudo certbot --nginx -d "$DOMENA" --non-interactive --keep-until-expiring --redirect < /dev/null; then
  echo "Certyfikat OK."
else
  echo "UWAGA: certyfikat nie został wydany – strona działa na razie po HTTP. Sprawdzę przyczynę."
fi
sudo nginx -t > /dev/null 2>&1 || { wycofaj; if sudo nginx -t; then sudo systemctl reload nginx; else echo "nginx -t nadal zgłasza błąd po wycofaniu – NIE przeładowuję nginx (działa poprzednia konfiguracja w pamięci)." >&2; fi; blad "konfiguracja po certbocie niepoprawna – wycofano Piecomat z nginx"; }

krok "5. Sprawdzenie"
echo "https://${DOMENA} bez hasła: HTTP $(curl -s -o /dev/null -w '%{http_code}' "https://${DOMENA}/" || echo brak) (oczekiwane 401)"
echo "taxi.finergy.pl: HTTP $(curl -s -o /dev/null -w '%{http_code}' https://taxi.finergy.pl/ || echo brak)"
for u in taxi-api taxi-adresy taxi-sim taxi-trasy taxi-voice taxi-whisper-akcent; do
  echo "$u: $(systemctl is-active "$u")"
done

echo
echo "== KONIEC: https://${DOMENA} (użytkownik: piecomat, hasło w pliku na serwerze)"
