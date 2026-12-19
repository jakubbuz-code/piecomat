#!/usr/bin/env bash
# Produkcja Piecomatu w nginx: osobny plik vhosta dla piecomat.pl (www → bez www), certyfikat Let's Encrypt.
# Bez hasła i bez nagłówka noindex (indeksowanie wyłącza/włącza zmienna NOINDEX w deploy/.env produkcji).
# Dodaje TYLKO /etc/nginx/sites-available/piecomat-produkcja (+ dowiązanie). Innych plików nginx (np. taxi, staging) nie zmienia.
# Przed każdym przeładowaniem nginx: nginx -t. Przy błędzie plik Piecomatu jest usuwany, a nginx zostaje bez zmian.
# Uruchamiaj jako użytkownik z sudo, z katalogu produkcji: PORT_APLIKACJI=3101 bash deploy/nginx-produkcja.sh
set -uo pipefail

DOMENA="${DOMENA:-piecomat.pl}"
PORT="${PORT_APLIKACJI:-3101}"
PLIK=/etc/nginx/sites-available/piecomat-produkcja
LINK=/etc/nginx/sites-enabled/piecomat-produkcja

krok() { echo; echo "== $*"; }
blad() { echo "BŁĄD: $*" >&2; exit 1; }
wycofaj() { sudo rm -f "$LINK" "$PLIK"; echo "Usunięto plik Piecomatu (produkcja) z nginx – konfiguracja nginx jak przed zmianą." >&2; }

krok "1. Sprawdzenia"
curl -fsS "http://127.0.0.1:${PORT}/api/zdrowie" > /dev/null || blad "Piecomat (produkcja) nie odpowiada na 127.0.0.1:${PORT}"
sudo nginx -t 2>/dev/null || blad "nginx -t zgłasza błąd jeszcze PRZED zmianami – nic nie ruszam"
command -v certbot > /dev/null || blad "brak certbota"
sudo certbot plugins 2>/dev/null | grep -q nginx || blad "brak wtyczki certbota dla nginx (python3-certbot-nginx)"
for d in "$DOMENA" "www.$DOMENA"; do
  IP_DNS="$(getent ahostsv4 "$d" | awk 'NR==1{print $1}')"
  echo "DNS $d -> ${IP_DNS:-brak}"
  [ -n "$IP_DNS" ] || blad "rekord DNS $d jeszcze nie działa – spróbuj za kilkanaście minut"
done

krok "2. Plik vhosta ${PLIK}"
sudo tee "$PLIK" > /dev/null <<EOF
# Piecomat – produkcja. Plik zarządzany przez deploy/nginx-produkcja.sh (repo piecomat).
server {
    listen 80;
    listen [::]:80;
    server_name www.${DOMENA};
    return 301 https://${DOMENA}\$request_uri;
}

server {
    listen 80;
    listen [::]:80;
    server_name ${DOMENA};

    client_max_body_size 20m;

    location / {
        proxy_pass http://127.0.0.1:${PORT};
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Request-Id \$request_id;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";
    }

    # Cron i monitor wywołują aplikację wewnętrznie – z internetu niedostępne.
    location /api/cron/ { return 404; }
}
EOF
sudo ln -sf "$PLIK" "$LINK"
if ! sudo nginx -t; then wycofaj; blad "nginx -t odrzucił konfigurację"; fi
sudo systemctl reload nginx || { wycofaj; sudo nginx -t && sudo systemctl reload nginx; blad "reload nginx nie powiódł się"; }
echo "nginx przeładowany (HTTP)."

krok "3. Certyfikat HTTPS (Let's Encrypt)"
if sudo certbot --nginx -d "$DOMENA" -d "www.$DOMENA" --non-interactive --keep-until-expiring --redirect < /dev/null; then
  echo "Certyfikat OK."
else
  echo "UWAGA: certyfikat nie został wydany – strona działa na razie po HTTP."
fi
sudo nginx -t > /dev/null 2>&1 || { wycofaj; if sudo nginx -t; then sudo systemctl reload nginx; else echo "nginx -t nadal zgłasza błąd po wycofaniu – NIE przeładowuję nginx (działa poprzednia konfiguracja w pamięci)." >&2; fi; blad "konfiguracja po certbocie niepoprawna – wycofano Piecomat z nginx"; }

krok "4. Sprawdzenie"
echo "https://${DOMENA}: HTTP $(curl -s -o /dev/null -w '%{http_code}' "https://${DOMENA}/" || echo brak) (oczekiwane 200)"
echo "https://www.${DOMENA}: HTTP $(curl -s -o /dev/null -w '%{http_code}' "https://www.${DOMENA}/" || echo brak) (oczekiwane 301)"
echo "robots.txt: $(curl -s "https://${DOMENA}/robots.txt" | head -n 3 | tr '\n' ' ')"
echo "taxi.finergy.pl: HTTP $(curl -s -o /dev/null -w '%{http_code}' https://taxi.finergy.pl/ || echo brak)"
for u in taxi-api taxi-adresy taxi-sim taxi-trasy taxi-voice taxi-whisper-akcent; do
  echo "$u: $(systemctl is-active "$u")"
done

echo
echo "== KONIEC: https://${DOMENA}"
