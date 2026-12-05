# Piecomat

Platforma piecomat.pl: dobór, porównanie i wycena źródeł ciepła z montażem i szacunkiem dotacji oraz przekazywanie zapytań do instalatorów.

## Stos

- Next.js (App Router) + TypeScript + Tailwind CSS
- PostgreSQL + Prisma (migracje w `prisma/migrations`)
- Czcionki Plus Jakarta Sans i Inter hostowane lokalnie (@fontsource)

## Uruchomienie lokalne

```bash
cp .env.example .env      # uzupełnij DATABASE_URL i SESSION_SECRET
npm install
npx prisma migrate dev
npm run dev               # http://localhost:3000
```

## Zasady

- Nie wymyślamy danych technicznych, cen, stawek ani kwot dotacji. Brak danych = `null` i status „do weryfikacji”; publicznie „wycena po kontakcie”.
- Dane pokazowe są zawsze oznaczone jako „demo”.
- Marka (nazwa, domena, kolory) w `src/config/marka.ts` i plikach `public/logo/`.
- Cały interfejs i treści wyłącznie po polsku.
