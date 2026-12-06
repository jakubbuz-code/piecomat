import { NextResponse } from "next/server";
import { cronAutoryzowany } from "@/lib/system/cron";
import { zdrowie } from "@/lib/system/serwer";

export const dynamic = "force-dynamic";

/**
 * Sprawdzenie działania (Docker HEALTHCHECK, deploy/monitor.sh). Publicznie tylko { ok, stan } – bez wersji,
 * czasu pracy i stanu kolejki. Szczegóły (wersja = commit, czas pracy, baza, kolejka wysyłek) tylko z nagłówkiem
 * „Authorization: Bearer $CRON_SECRET”. 503 tylko przy niedziałającej bazie; zaległa kolejka = stan „uwaga” z kodem 200.
 */
export async function GET(req: Request) {
  const z = await zdrowie();
  const tresc = cronAutoryzowany(req.headers.get("authorization")) ? z.tresc : { ok: z.tresc.ok, stan: z.tresc.stan };
  return NextResponse.json(tresc, { status: z.kod, headers: { "cache-control": "no-store" } });
}
