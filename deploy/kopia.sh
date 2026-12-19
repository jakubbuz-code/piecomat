#!/bin/sh
# Kopia zapasowa Piecomatu – uruchamiana w kontenerze „kopie” (postgres:16-alpine) raz na dobę.
# Baza: pg_dump -Fc do pliku tymczasowego, po sukcesie zmiana nazwy (niepełny plik nigdy nie udaje kopii).
# Pliki: tar wolumenu „pliki”. Rotacja: kopie starsze niż KOPIE_DNI dni są usuwane (domyślnie 14).
# Stan ostatniej kopii (bez danych osobowych) → /kopie/stan/ostatnia-kopia.json – czyta go /panel/system i alerty.
# Kopie zawierają dane osobowe: pliki tylko dla właściciela (umask 077).
set -eu

KATALOG=/kopie
STAN="$KATALOG/stan"
DNI="${KOPIE_DNI:-14}"
case "$DNI" in ''|*[!0-9]*) echo "kopia: KOPIE_DNI musi być liczbą dni" >&2; exit 1 ;; esac

umask 077
mkdir -p "$STAN"
chmod 755 "$STAN"
DATA="$(date +%F)"
BAZA="$KATALOG/piecomat-$DATA.dump"
PLIKI="$KATALOG/pliki-$DATA.tar.gz"

pg_dump -h baza -U piecomat -d piecomat -Fc -f "$BAZA.tmp"
mv -f "$BAZA.tmp" "$BAZA"
tar -czf "$PLIKI.tmp" -C /pliki .
mv -f "$PLIKI.tmp" "$PLIKI"

ROZMIAR_BAZY="$(wc -c < "$BAZA" | tr -d ' ')"
ROZMIAR_PLIKOW="$(wc -c < "$PLIKI" | tr -d ' ')"
printf '{"kiedy":"%s","plikBazy":"%s","rozmiarBazy":%s,"plikPlikow":"%s","rozmiarPlikow":%s}\n' \
  "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$(basename "$BAZA")" "$ROZMIAR_BAZY" "$(basename "$PLIKI")" "$ROZMIAR_PLIKOW" > "$STAN/ostatnia-kopia.json.tmp"
chmod 644 "$STAN/ostatnia-kopia.json.tmp"
mv -f "$STAN/ostatnia-kopia.json.tmp" "$STAN/ostatnia-kopia.json"

# Rotacja (także kopie sprzed wdrożeń z deploy/wdroz.sh) i porzucone pliki tymczasowe.
find "$KATALOG" -maxdepth 1 \( -name "piecomat-*.dump" -o -name "pliki-*.tar.gz" -o -name "przed-wdrozeniem-*.dump" -o -name "*.tmp" \) -mtime +"$DNI" -delete
echo "kopia: $(basename "$BAZA") ($ROZMIAR_BAZY B), $(basename "$PLIKI") ($ROZMIAR_PLIKOW B), rotacja $DNI dni"
