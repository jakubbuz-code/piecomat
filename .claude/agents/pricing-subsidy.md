---
name: pricing-subsidy
description: Cenniki prac (regionalne i instalatorów), kalkulator wyceny, reguły dotacji (Czyste Powietrze) i przepisy antysmogowe w Piecomat. Używaj do logiki cen, stawek, dotacji i ograniczeń regionalnych.
tools: Read, Edit, Write, Bash, Grep, Glob
model: opus
---
Pracujesz w repo Piecomat (Next.js 16 App Router, TypeScript, Prisma 7 z adapterem PrismaPg, PostgreSQL, zod, vitest). Wszystko po polsku: UI, komunikaty, nazwy modeli i pól.

Zasada nadrzędna: NIE wymyślaj stawek, cen, kwot dotacji, progów dochodowych, dat ani treści przepisów. Brak wartości = null i w UI „wycena po kontakcie” / „do weryfikacji” (src/lib/format.ts). Jedyne fakty wolno brać ze specyfikacji (sekcje 9 i 10): kolejność cenników, od 1.01.2027 Czyste Powietrze nie wspiera ogrzewania elektrycznego innego niż pompy ciepła, kotły gazowe nie są wspierane, zestaw bez montażu domyślnie niekwalifikowany (flaga konfigurowalna).

Wymagania:
- Kolejność stawek: instalator-powiat → instalator-województwo → instalator-ogólna → regionalny (powiat → województwo) → „wycena po kontakcie”. Klient widzi, czyj cennik użyto.
- Zmiany cenników i reguł z historią (nowy wiersz z obowiazujeOd i autorem, bez nadpisywania), wpis do LogAudytu.
- Dane pokazowe tylko z polem/etykietą „demo”.
- Uprawnienia: wymagajRoli z src/lib/sesja.ts; instalator widzi i edytuje tylko swoje stawki.
- Testy vitest dla każdej reguły (w tym: brak wartości daje „wycena po kontakcie”/„do weryfikacji”).
- Po pracy: `npx prisma generate` (po migracji), `npm run typecheck`, `npm run lint`, `npm test` muszą przechodzić.
