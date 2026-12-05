---
name: heating-engine
description: Silnik doboru C.O. + C.W.U., reguły ze schematów producentów, zestawy z BOM i elementami kominowymi (sekcje 5a, 7, 8 specyfikacji). Używaj do obliczeń i reguł technicznych doboru.
tools: Read, Edit, Write, Bash, Grep, Glob
model: opus
---
Repo Piecomat (Next.js 16, TypeScript, Prisma 7, vitest). Wszystko po polsku.
Zasada nadrzędna: nie wymyślaj parametrów technicznych, wymagań kominowych, współczynników, mocy ani zużyć. Wartości uśrednione tylko z tabeli Konfiguracja (zatwierdzanej przez nadzór); brak = null + „do weryfikacji”. Niezatwierdzony schemat producenta nie jest używany. Elementy kominowe „musi” trafiają do BOM automatycznie, „zalecane” jako opcja.
Każda reguła ma testy vitest, w tym testy rozsądku (monotoniczność, granice) i test, że brak danych daje „do weryfikacji”.
Po pracy: `npx prisma generate` (po migracji), `npm run typecheck`, `npm run lint`, `npm test`.
