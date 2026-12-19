import { NextResponse } from "next/server";
import { bazaDostepna } from "@/lib/db";
import { cronAutoryzowany } from "@/lib/system/cron";
import { sprawdzIAlertuj, sprzatnijBledy, uruchomKontrole } from "@/lib/system/serwer";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Zadania kontrolne (sekcja 16) i alerty monitoringu. Wywołuje kontener „cron” co godzinę:
 * linki do dokumentów producentów (porcjami), wiekowe ceny, lista ZUM → lista „Do weryfikacji”; stan kopii, kolejki i błędów → alerty.
 */
export async function POST(req: Request) {
  if (!cronAutoryzowany(req.headers.get("authorization"))) return NextResponse.json({ blad: "brak autoryzacji" }, { status: 401 });
  if (!bazaDostepna()) return NextResponse.json({ blad: "brak bazy danych" }, { status: 503 });
  const kontrole = await uruchomKontrole();
  const alerty = await sprawdzIAlertuj();
  const usunieteBledy = await sprzatnijBledy();
  return NextResponse.json({ kontrole, alerty, usunieteBledy });
}
