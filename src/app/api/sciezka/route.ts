import { NextResponse } from "next/server";
import { bazaDostepna } from "@/lib/db";
import { adresKlienta, KLUCZ_BEZ_IP } from "@/lib/ip";
import { limitWPamieci, schematZdarzenia } from "@/lib/sciezka/lejek";
import { zapiszZdarzenie } from "@/lib/sciezka/serwer";

export const dynamic = "force-dynamic";

/** Limit techniczny na IP (w pamięci procesu, IP nie trafia do bazy): 30 zdarzeń na minutę; bez IP – wspólny licznik 300/min. */
const zIp = limitWPamieci({ limit: 30, oknoMs: 60_000 });
const bezIp = limitWPamieci({ limit: 300, oknoMs: 60_000 });

/**
 * Zdarzenie ścieżki z przeglądarki (start doboru, wynik). Bez danych osobowych: nie zapisujemy IP, ciasteczek
 * ani identyfikatorów – tylko etap, kategorię i województwo. Odpowiedź zawsze 204 (brak informacji zwrotnej dla botów).
 */
export async function POST(req: Request) {
  if (!bazaDostepna()) return new NextResponse(null, { status: 204 });
  const ip = adresKlienta(req.headers);
  if (!(ip ? zIp(ip) : bezIp(KLUCZ_BEZ_IP))) return new NextResponse(null, { status: 204 });
  const tekst = await req.text().catch(() => "");
  if (tekst.length > 500) return new NextResponse(null, { status: 204 });
  let surowe: unknown;
  try { surowe = JSON.parse(tekst); } catch { return new NextResponse(null, { status: 204 }); }
  const w = schematZdarzenia.safeParse(surowe);
  if (w.success) await zapiszZdarzenie(w.data.etap, { kategoria: w.data.kategoria, wojewodztwo: w.data.wojewodztwo });
  return new NextResponse(null, { status: 204 });
}
