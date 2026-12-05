import { NextResponse } from "next/server";
import { bazaDostepna, db } from "@/lib/db";
import { kampaniaPubliczna, zliczZdarzenie } from "@/lib/reklamy/baza";
import { ciasteczkoZNaglowka, moznaMierzyc } from "@/lib/zgodyCookies";

export const dynamic = "force-dynamic";

/**
 * Kliknięcie reklamy: przekierowanie wyłącznie na link zapisany w zaakceptowanej kampanii (bez otwartego przekierowania).
 * Kliknięcie liczone tylko po zgodzie na cookies statystyczne – bez zgody przekierowujemy bez zliczania.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const strona = new URL("/", req.url);
  if (!bazaDostepna() || !/^[a-z0-9]{20,40}$/.test(id)) return NextResponse.redirect(strona, 303);
  const k = await kampaniaPubliczna(db(), id);
  if (!k) return NextResponse.redirect(strona, 303);
  if (moznaMierzyc(ciasteczkoZNaglowka(req.headers.get("cookie")))) await zliczZdarzenie(db(), k.id, "klikniecie").catch(() => {});
  return NextResponse.redirect(k.link, { status: 303, headers: { "referrer-policy": "no-referrer", "cache-control": "no-store" } });
}
