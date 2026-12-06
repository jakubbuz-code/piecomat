import { NextResponse } from "next/server";
import { zdrowie } from "@/lib/system/serwer";

export const dynamic = "force-dynamic";

/**
 * Sprawdzenie działania (Docker HEALTHCHECK, deploy/monitor.sh). Bez danych osobowych i szczegółów błędów:
 * wersja (commit), czas pracy, stan bazy, liczba zaległych wysyłek w kolejce i wiek najstarszej.
 * 503 tylko przy niedziałającej bazie; zaległa kolejka = stan „uwaga” z kodem 200.
 */
export async function GET() {
  const z = await zdrowie();
  return NextResponse.json(z.tresc, { status: z.kod, headers: { "cache-control": "no-store" } });
}
