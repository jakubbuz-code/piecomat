import { NextResponse } from "next/server";
import { bazaDostepna } from "@/lib/db";
import { odswiezFeedy } from "@/lib/gdzieKupic/serwer";
import { cronAutoryzowany } from "@/lib/system/cron";

export const dynamic = "force-dynamic";

/** Odświeżenie feedów sklepów z adresem (np. co 6 h): `curl -X POST -H "Authorization: Bearer $CRON_SECRET" …/api/cron/oferty`. */
export async function POST(req: Request) {
  if (!cronAutoryzowany(req.headers.get("authorization"))) return NextResponse.json({ blad: "brak autoryzacji" }, { status: 401 });
  if (!bazaDostepna()) return NextResponse.json({ blad: "brak bazy danych" }, { status: 503 });
  return NextResponse.json(await odswiezFeedy());
}
