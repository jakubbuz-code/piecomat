import { NextResponse } from "next/server";
import { dostawcaAnalityki } from "@/lib/analityka/analityka";

export const dynamic = "force-dynamic";

/**
 * Wybrany dostawca analityki (ANALITYKA_DOSTAWCA, odczyt w czasie działania – bez przebudowy obrazu).
 * Przeglądarka pyta o niego dopiero po zgodzie na cookies statystyczne.
 */
export function GET() {
  return NextResponse.json({ dostawca: dostawcaAnalityki(process.env.ANALITYKA_DOSTAWCA) }, { headers: { "cache-control": "no-store" } });
}
