# Wdrożenie Piecomatu (Docker)

Pełna instrukcja: [docs/wdrozenie.md](../docs/wdrozenie.md) – staging i produkcja, zmienne środowiskowe, sekrety, aktualizacja,
wycofanie wersji, migracje, kopie zapasowe z testem odtworzenia, monitoring i alerty, checklista przed startem publicznym.

Skrót:

| Polecenie | Co robi |
| --- | --- |
| `bash deploy/pierwsze-uruchomienie.sh` | pierwsze uruchomienie stagingu (`.env` z losowymi sekretami, budowa, dane startowe) |
| `bash deploy/nginx-staging.sh` | vhost `staging.piecomat.pl` z hasłem i certyfikatem |
| `PORT_APLIKACJI=3101 bash deploy/nginx-produkcja.sh` | vhost `piecomat.pl` (+ `www`) i certyfikat |
| `./deploy/wdroz.sh [gałąź]` | aktualizacja: kopia przed wdrożeniem, budowa z wersją, migracje, restart |
| `./deploy/wycofaj.sh [commit]` | lista wersji / powrót aplikacji do poprzedniego obrazu |
| `bash deploy/test-odtworzenia.sh` | test odtworzenia najnowszej kopii w jednorazowym kontenerze bez sieci |

Piecomat działa jako osobny projekt Docker Compose (`COMPOSE_PROJECT_NAME`): własna sieć, kontenery, baza bez portów na zewnątrz,
aplikacja tylko na `127.0.0.1:${PORT_APLIKACJI}`. Nie zmienia konfiguracji innych aplikacji na serwerze.
