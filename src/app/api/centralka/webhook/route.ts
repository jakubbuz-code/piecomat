import { NextResponse } from "next/server";
import { bazaDostepna, db } from "@/lib/db";
import { odszyfruj } from "@/lib/sekrety";
import { obsluzZdarzenie, wczytajCentralke } from "@/lib/centralka/baza";
import { operatorVoip } from "@/lib/centralka/operator";
import { schematZdarzenia } from "@/lib/centralka/zdarzenia";

export const dynamic = "force-dynamic";

/** Limit rozmiaru treści webhooka (zdarzenie statusu to kilkaset bajtów). */
const MAKS_BAJTOW = 8 * 1024;

/**
 * Webhook statusu połączenia od operatora VoIP (15j). Podpis sprawdzany przed jakimkolwiek parsowaniem,
 * treść walidowana schematem zod (pola nieznane odrzucane). Bez sekretu w ustawieniach webhook jest nieaktywny.
 */
export async function POST(req: Request) {
  if (!bazaDostepna()) return NextResponse.json({ blad: "usługa niedostępna" }, { status: 503 });
  const u = await wczytajCentralke(db());
  if (!u.wlaczony || !u.sekretWebhooka) return NextResponse.json({ blad: "webhook centralki nieaktywny" }, { status: 503 });
  const dl = Number(req.headers.get("content-length") ?? "0");
  if (dl > MAKS_BAJTOW) return NextResponse.json({ blad: "za duże żądanie" }, { status: 413 });
  const body = await req.text();
  if (Buffer.byteLength(body) > MAKS_BAJTOW) return NextResponse.json({ blad: "za duże żądanie" }, { status: 413 });

  const operator = operatorVoip();
  let sekret: string;
  try { sekret = odszyfruj(u.sekretWebhooka); } catch { return NextResponse.json({ blad: "błąd konfiguracji" }, { status: 503 }); }
  if (!operator.sprawdzWebhook(sekret, body, req.headers)) return NextResponse.json({ blad: "niepoprawny podpis" }, { status: 401 });

  let json: unknown;
  try { json = JSON.parse(body); } catch { return NextResponse.json({ blad: "niepoprawny JSON" }, { status: 400 }); }
  const e = schematZdarzenia.safeParse(json);
  if (!e.success) return NextResponse.json({ blad: "niepoprawne dane" }, { status: 422 });

  const w = await obsluzZdarzenie(db(), e.data, operator);
  if (!w.ok) return NextResponse.json({ blad: w.blad }, { status: w.kod });
  return NextResponse.json({ ok: true, zmiana: w.zmiana });
}
