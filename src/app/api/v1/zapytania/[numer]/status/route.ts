import { NextResponse } from "next/server";
import { z } from "zod";
import { bazaDostepna } from "@/lib/db";
import { zmienStatus } from "@/lib/zapytania/obsluga";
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

  const w2 = await zmienStatus(instalatorId, numer, w.data.status, `api:${instalatorId}`, w.data.powod);
  if (!w2.ok) {
    const nieMa = w2.blad === "Nie znaleziono zapytania.";
    return NextResponse.json({ blad: nieMa ? "nie znaleziono" : w2.blad }, { status: nieMa ? 404 : 409 });
  }
  return NextResponse.json({ numer, status: w.data.status.toLowerCase(), poprzedni: w2.poprzedni!.toLowerCase() });
}
