import { NextResponse } from "next/server";
import { bazaDostepna, db } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Sprawdzenie działania (Docker HEALTHCHECK, monitoring dostępności). Bez szczegółów błędów na zewnątrz. */
export async function GET() {
  if (!bazaDostepna()) return NextResponse.json({ ok: false, baza: "brak konfiguracji" }, { status: 503 });
  try {
    await db().$queryRaw`SELECT 1`;
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false, baza: "niedostępna" }, { status: 503 });
  }
}
