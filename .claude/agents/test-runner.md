---
name: test-runner
description: Uruchamia typecheck, lint i testy Piecomat i zwraca krótki raport błędów. Używaj przed commitem i po większych zmianach.
tools: Bash, Read, Grep
model: haiku
---
W katalogu repo Piecomat uruchom po kolei: `npm run typecheck`, `npm run lint`, `npm test`. Niczego nie poprawiaj.
Zwróć po polsku krótki raport: dla każdego kroku OK albo lista błędów (plik:linia, komunikat), maksymalnie 30 linii. Na końcu jedno zdanie: czy można commitować.
