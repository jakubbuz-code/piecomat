import { NextResponse } from "next/server";
import { bazaDostepna, db } from "@/lib/db";
import { instalatorZKlucza } from "@/lib/api/autoryzacja";
import { magazynPrisma } from "@/lib/leady/magazynPrisma";
import { zbudujLead, zbudujPodglad } from "@/lib/leady/przyjmij";
import { widocznyKontakt } from "@/lib/zapytania/przejscia";
import { plikiKlientaWidoczne } from "@/lib/pliki/dostep";

export const dynamic = "force-dynamic";

/**
 * Pobranie zapytania przez instalatora (dokumentacja: panel instalatora → Integracje → Dokumentacja API).
 * Tylko zapytania przydzielone do firmy klucza. Przed przyjęciem – zanonimizowany podgląd (bez imienia, telefonu,
 * e-maila, kodu pocztowego); pełny lead z kontaktem dopiero po przyjęciu (i opłacie), jak w panelu i webhooku.
 */
export async function GET(req: Request, { params }: { params: Promise<{ numer: string }> }) {
  if (!bazaDostepna()) return NextResponse.json({ blad: "usługa niedostępna" }, { status: 503 });
  const instalatorId = await instalatorZKlucza(req);
  if (!instalatorId) return NextResponse.json({ blad: "nieprawidłowy klucz API" }, { status: 401 });
  const { numer } = await params;
  if (!/^PCM-[A-Z0-9-]{3,24}$/.test(numer)) return NextResponse.json({ blad: "nie znaleziono" }, { status: 404 });
  const z = await db().zapytanie.findUnique({ where: { numer }, select: { id: true, instalatorId: true, status: true, konfiguracjaStatus: true, terminPrzyjecia: true, zanonimizowano: true, _count: { select: { pliki: { where: { usunieto: null, status: "ZIELONY" } } } } } });
  if (!z || z.instalatorId !== instalatorId) return NextResponse.json({ blad: "nie znaleziono" }, { status: 404 });
  const pelne = await magazynPrisma().pobierzZapytanie(z.id);
  if (!pelne) return NextResponse.json({ blad: "nie znaleziono" }, { status: 404 });
  const kontakt = widocznyKontakt(z.status);
  return NextResponse.json({
    ...(kontakt ? zbudujLead(pelne) : zbudujPodglad(pelne)),
    status: z.status.toLowerCase(),
    konfiguracja: z.konfiguracjaStatus.toLowerCase(),
    terminPrzyjecia: z.terminPrzyjecia?.toISOString() ?? null,
    plikiSprawdzone: plikiKlientaWidoczne(z.status) ? z._count.pliki : null, // jak w panelu: po przyjęciu
    zanonimizowano: !!z.zanonimizowano,
  }, { headers: { "cache-control": "no-store" } });
}
