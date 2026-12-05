import { NextResponse } from "next/server";
import { bazaDostepna } from "@/lib/db";
import { schematZdarzenia } from "@/lib/sciezka/lejek";
import { zapiszZdarzenie } from "@/lib/sciezka/serwer";

export const dynamic = "force-dynamic";

/**
 * Zdarzenie ścieżki z przeglądarki (start doboru, wynik). Bez danych osobowych: nie zapisujemy IP, ciasteczek
 * ani identyfikatorów – tylko etap, kategorię i województwo. Odpowiedź zawsze 204 (brak informacji zwrotnej dla botów).
 */
export async function POST(req: Request) {
  if (!bazaDostepna()) return new NextResponse(null, { status: 204 });
  const tekst = await req.text().catch(() => "");
  if (tekst.length > 500) return new NextResponse(null, { status: 204 });
  let surowe: unknown;
  try { surowe = JSON.parse(tekst); } catch { return new NextResponse(null, { status: 204 }); }
  const w = schematZdarzenia.safeParse(surowe);
  if (w.success) await zapiszZdarzenie(w.data.etap, { kategoria: w.data.kategoria, wojewodztwo: w.data.wojewodztwo });
  return new NextResponse(null, { status: 204 });
}
