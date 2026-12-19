import { NextResponse } from "next/server";
import { adresKlienta } from "@/lib/ip";
import { wLimicieAsystenta } from "@/lib/asystent/limit";
import { indeksAsystenta } from "@/lib/asystent/serwer";
import { MAKS_DLUGOSC_PYTANIA, odpowiedz } from "@/lib/asystent/odpowiedz";
import { trybModelu } from "@/lib/asystent/model";

export const dynamic = "force-dynamic";

const blad = (b: string, status = 400) => NextResponse.json({ blad: b }, { status });

/**
 * Asystent: POST { pytanie } → odpowiedź z bazy wiedzy Piecomatu (z cytowaniem źródeł).
 * Bez zapisu treści pytania i bez zapisu IP (IP tylko jako klucz limitu w pamięci).
 */
export async function POST(req: Request) {
  if (!wLimicieAsystenta(adresKlienta(req.headers))) return blad("Za dużo pytań w krótkim czasie. Spróbuj ponownie za godzinę.", 429);
  let dane: unknown;
  try { dane = await req.json(); } catch { return blad("Niepoprawne dane zapytania."); }
  const pytanie = typeof (dane as { pytanie?: unknown })?.pytanie === "string" ? (dane as { pytanie: string }).pytanie.trim() : "";
  if (pytanie.length < 3) return blad("Wpisz pytanie (co najmniej 3 znaki).");
  if (pytanie.length > MAKS_DLUGOSC_PYTANIA) return blad(`Pytanie może mieć najwyżej ${MAKS_DLUGOSC_PYTANIA} znaków.`);
  const wynik = await odpowiedz(pytanie, { indeks: await indeksAsystenta(), zModelem: trybModelu() });
  return NextResponse.json(wynik, { headers: { "cache-control": "no-store" } });
}
