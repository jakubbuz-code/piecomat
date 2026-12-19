import { NextResponse } from "next/server";
import { bazaDostepna, db } from "@/lib/db";
import { obsluzZdarzenie, wczytajCentralke } from "@/lib/centralka/baza";
import { operatorVoip } from "@/lib/centralka/operator";
import { zweryfikujWebhook } from "@/lib/centralka/webhook";
import { schematZdarzenia } from "@/lib/centralka/zdarzenia";

export const dynamic = "force-dynamic";

/**
 * Webhook statusu połączenia od operatora (15j, połączenia pomostowe): zestawiono / nieodebrane / zakończono + czas
 * i URL nagrania. Podpis sprawdzany przed parsowaniem (OPERATOR_POLACZEN_SEKRET albo sekret z panelu), treść walidowana
 * schematem zod (pola nieznane odrzucane). Idempotentny: powtórzone zdarzenie nic nie zmienia.
 */
export async function POST(req: Request) {
  if (!bazaDostepna()) return NextResponse.json({ blad: "usługa niedostępna" }, { status: 503 });
  const operator = operatorVoip();
  const v = await zweryfikujWebhook(req, await wczytajCentralke(db()), operator);
  if (!v.ok) return NextResponse.json({ blad: v.blad }, { status: v.status });

  let json: unknown;
  try { json = JSON.parse(v.body); } catch { return NextResponse.json({ blad: "niepoprawny JSON" }, { status: 400 }); }
  const e = schematZdarzenia.safeParse(json);
  if (!e.success) return NextResponse.json({ blad: "niepoprawne dane" }, { status: 422 });

  const w = await obsluzZdarzenie(db(), e.data, operator);
  if (!w.ok) return NextResponse.json({ blad: w.blad }, { status: w.kod });
  return NextResponse.json({ ok: true, zmiana: w.zmiana });
}
