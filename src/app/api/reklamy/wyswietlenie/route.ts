import { NextResponse } from "next/server";
import { z } from "zod";
import { bazaDostepna, db } from "@/lib/db";
import { kampaniaPubliczna, zliczZdarzenie } from "@/lib/reklamy/baza";
import { ciasteczkoZNaglowka, moznaMierzyc } from "@/lib/zgodyCookies";
import { adresKlienta } from "@/lib/ip";
import { wLimicie, zNaszejStrony } from "@/lib/reklamy/limit";

export const dynamic = "force-dynamic";

const cialo = z.object({ kampaniaId: z.string().regex(/^[a-z0-9]{20,40}$/) }).strict();

/**
 * Wyświetlenie reklamy – zbiorczy licznik dzienny, tylko po zgodzie na cookies statystyczne i tylko z naszej strony
 * (Sec-Fetch-Site: same-origin; brak nagłówka = bez zliczenia). Limit w pamięci na IP + kampanię – licznik przybliżony.
 */
export async function POST(req: Request) {
  const brak = new NextResponse(null, { status: 204 });
  if (!bazaDostepna()) return brak;
  if (!moznaMierzyc(ciasteczkoZNaglowka(req.headers.get("cookie")))) return brak;
  if (!zNaszejStrony(req.headers)) return brak;
  const tekst = await req.text();
  if (tekst.length > 200) return NextResponse.json({ blad: "za duże żądanie" }, { status: 413 });
  let json: unknown;
  try { json = JSON.parse(tekst); } catch { return NextResponse.json({ blad: "niepoprawny JSON" }, { status: 400 }); }
  const d = cialo.safeParse(json);
  if (!d.success) return NextResponse.json({ blad: "niepoprawne dane" }, { status: 422 });
  const k = await kampaniaPubliczna(db(), d.data.kampaniaId);
  if (k && wLimicie(adresKlienta(req.headers), k.id, "wyswietlenie")) await zliczZdarzenie(db(), k.id, "wyswietlenie");
  return brak;
}
