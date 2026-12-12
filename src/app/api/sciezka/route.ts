import { NextResponse } from "next/server";
import { bazaDostepna } from "@/lib/db";
import { adresKlienta, KLUCZ_BEZ_IP } from "@/lib/ip";
import { limitWPamieci, zdarzenieZTresci } from "@/lib/sciezka/lejek";
import { zapiszZdarzenie } from "@/lib/sciezka/serwer";

export const dynamic = "force-dynamic";

/** Limit techniczny na IP (w pamięci procesu, IP nie trafia do bazy): 30 zdarzeń na minutę; bez IP – wspólny licznik 300/min. */
const zIp = limitWPamieci({ limit: 30, oknoMs: 60_000 });
const bezIp = limitWPamieci({ limit: 300, oknoMs: 60_000 });

/**
 * Zdarzenie lejka z przeglądarki (funkcja `zdarzenie` z src/lib/analityka/zdarzenia.ts; stary format { etap } też).
 * Bez danych osobowych: nie zapisujemy IP ani ciasteczek – tylko etap, krok, kategorię, województwo, kategorię źródła
 * i losowy identyfikator przebiegu (karta przeglądarki). Odpowiedź zawsze 204 (brak informacji zwrotnej dla botów).
 */
export async function POST(req: Request) {
  if (!bazaDostepna()) return new NextResponse(null, { status: 204 });
  const ip = adresKlienta(req.headers);
  if (!(ip ? zIp(ip) : bezIp(KLUCZ_BEZ_IP))) return new NextResponse(null, { status: 204 });
  const tekst = await req.text().catch(() => "");
  if (tekst.length > 500) return new NextResponse(null, { status: 204 });
  let surowe: unknown;
  try { surowe = JSON.parse(tekst); } catch { return new NextResponse(null, { status: 204 }); }
  const w = zdarzenieZTresci(surowe);
  if (w) await zapiszZdarzenie(w.etap, w);
  return new NextResponse(null, { status: 204 });
}
