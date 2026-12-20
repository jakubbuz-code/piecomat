import { NextResponse } from "next/server";
import { z } from "zod";
import { bazaDostepna, db } from "@/lib/db";
import { wczytajCentralke } from "@/lib/centralka/baza";
import { operatorPolaczen } from "@/lib/centralka/operator";
import { polaczeniePrzychodzace } from "@/lib/centralka/pomostoweBaza";
import { zweryfikujWebhook } from "@/lib/centralka/webhook";

export const dynamic = "force-dynamic";

const schemat = z.object({
  idPolaczenia: z.string().min(3).max(120).regex(/^[A-Za-z0-9._:-]+$/),
  /** Numer dzwoniącego (klienta) – tylko do wyszukania zapytania, nie trafia do logów. */
  numerDzwoniacego: z.string().min(3).max(20).regex(/^\+?[\d\s-]+$/),
  kiedy: z.iso.datetime({ offset: true }).transform((s) => new Date(s)),
}).strict();

/**
 * Połączenie przychodzące na numer Piecomatu (klient oddzwania): operator pyta, komu przekazać rozmowę.
 * Odpowiedź: { akcja: "polacz", numer, komunikatNagrywania, polaczenieId } – połącz z przydzieloną firmą,
 * albo { akcja: "konsultant", powod } – kolejka konsultanta Piecomatu. Podpis jak w webhooku statusu.
 * Dalsze statusy tej rozmowy operator wysyła na /api/centralka/webhook z tym samym idPolaczenia.
 */
export async function POST(req: Request) {
  if (!bazaDostepna()) return NextResponse.json({ blad: "usługa niedostępna" }, { status: 503 });
  const operator = operatorPolaczen();
  const v = await zweryfikujWebhook(req, await wczytajCentralke(db()), operator);
  if (!v.ok) return NextResponse.json({ blad: v.blad }, { status: v.status });
  let json: unknown;
  try { json = JSON.parse(v.body); } catch { return NextResponse.json({ blad: "niepoprawny JSON" }, { status: 400 }); }
  const e = schemat.safeParse(json);
  if (!e.success) return NextResponse.json({ blad: "niepoprawne dane" }, { status: 422 });
  return NextResponse.json(await polaczeniePrzychodzace(e.data, operator));
}
