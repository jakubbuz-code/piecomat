import { NextResponse } from "next/server";
import { bazaDostepna } from "@/lib/db";
import { zapytanieStrefy } from "@/lib/strefa/serwer";
import { eksportZapytania } from "@/lib/rodo/serwer";

export const dynamic = "force-dynamic";

/** Eksport danych zapytania przez klienta ze strefy (art. 15 RODO). Token w treści POST – nie trafia do adresu ani logów. */
export async function POST(req: Request) {
  if (!bazaDostepna()) return NextResponse.json({ blad: "Strefa klienta jest chwilowo niedostępna." }, { status: 503 });
  let f: FormData;
  try { f = await req.formData(); } catch { return NextResponse.json({ blad: "Niepoprawne dane." }, { status: 400 }); }
  const t = f.get("t");
  const id = await zapytanieStrefy(typeof t === "string" ? t : "");
  const dane = id ? await eksportZapytania(id, "klient:strefa") : null;
  if (!dane) return NextResponse.json({ blad: "Link do strefy klienta jest nieważny lub wygasł." }, { status: 403 });
  return new NextResponse(JSON.stringify(dane, null, 2), {
    headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="piecomat-moje-dane-${new Date().toISOString().slice(0, 10)}.json"`, "Cache-Control": "no-store" },
  });
}
