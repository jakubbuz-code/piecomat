import { NextResponse } from "next/server";
import { z } from "zod";
import { bazaDostepna, db } from "@/lib/db";
import { instalatorZKlucza } from "@/lib/api/autoryzacja";

export const dynamic = "force-dynamic";

const STATUSY = ["PRZYJETE", "ODRZUCONE", "KONTAKT", "OGLEDZINY", "OFERTA", "MONTAZ", "WYGRANA", "PRZEGRANA"] as const;
const cialo = z.object({
  status: z.string().transform((s) => s.toUpperCase()).pipe(z.enum(STATUSY)),
  powod: z.string().trim().max(500).optional(),
});

/** Zwrot statusu zapytania z systemu instalatora (sekcja 12: „statusy mogą wracać przez API”). */
export async function PATCH(req: Request, { params }: { params: Promise<{ numer: string }> }) {
  if (!bazaDostepna()) return NextResponse.json({ blad: "usługa niedostępna" }, { status: 503 });
  const instalatorId = await instalatorZKlucza(req);
  if (!instalatorId) return NextResponse.json({ blad: "nieprawidłowy klucz API" }, { status: 401 });

  const { numer } = await params;
  let json: unknown;
  try { json = await req.json(); } catch { return NextResponse.json({ blad: "niepoprawny JSON" }, { status: 400 }); }
  const w = cialo.safeParse(json);
  if (!w.success) return NextResponse.json({ blad: "niepoprawne dane", dozwoloneStatusy: STATUSY.map((s) => s.toLowerCase()) }, { status: 422 });
  if (w.data.status === "ODRZUCONE" && !w.data.powod) return NextResponse.json({ blad: "odrzucenie wymaga powodu" }, { status: 422 });

  const z = await db().zapytanie.findUnique({ where: { numer } });
  // Instalator widzi wyłącznie swoje zapytania – cudze i nieistniejące dają ten sam 404.
  if (!z || z.instalatorId !== instalatorId) return NextResponse.json({ blad: "nie znaleziono" }, { status: 404 });

  const przed = z.status;
  await db().$transaction([
    db().zapytanie.update({ where: { id: z.id }, data: { status: w.data.status } }),
    db().logAudytu.create({ data: { akcja: "zapytanie.status.api", obiekt: "Zapytanie", obiektId: z.id, zmiany: { kto: `api:${instalatorId}`, przed, po: w.data.status, powod: w.data.powod ?? null } } }),
  ]);
  return NextResponse.json({ numer, status: w.data.status.toLowerCase(), poprzedni: przed.toLowerCase() });
}
