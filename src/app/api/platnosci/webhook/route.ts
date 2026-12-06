import { NextResponse } from "next/server";
import { bazaDostepna } from "@/lib/db";
import { operatorPlatnosciKlienta, sekretWebhooka } from "@/lib/sprzedaz/operator";
import { przyjmijPowiadomienie } from "@/lib/sprzedaz/serwer";

export const dynamic = "force-dynamic";

const MAKS_BAJTOW = 16 * 1024;

/**
 * Powiadomienie operatora płatności o płatności klienta (etap 15). Podpis HMAC (X-Piecomat-Signature) z sekretem
 * PLATNOSCI_WEBHOOK_SEKRET; bez sekretu albo poza trybem testowym – 503. Idempotentne: ponowione powiadomienie → 200. Wpłata
 * dla anulowanej płatności → 200 z flagą doWyjasnienia (bez księgowania, alert do nadzoru).
 */
export async function POST(req: Request) {
  const operator = operatorPlatnosciKlienta();
  const sekret = sekretWebhooka();
  if (!operator || !sekret || !bazaDostepna()) return NextResponse.json({ blad: "płatności niedostępne" }, { status: 503 });
  // Najpierw deklarowana długość (bez czytania treści), potem faktyczny rozmiar w bajtach (UTF-8, nie znakach).
  const dlugosc = Number(req.headers.get("content-length") ?? "");
  if (Number.isFinite(dlugosc) && dlugosc > MAKS_BAJTOW) return NextResponse.json({ blad: "za duże żądanie" }, { status: 413 });
  const body = await req.text();
  if (Buffer.byteLength(body, "utf8") > MAKS_BAJTOW) return NextResponse.json({ blad: "za duże żądanie" }, { status: 413 });
  const p = operator.odczytajPowiadomienie(body, req.headers.get("x-piecomat-signature"), sekret);
  if (!p.ok) return NextResponse.json({ blad: p.blad }, { status: p.blad === "nieprawidłowy podpis" ? 401 : 400 });
  const w = await przyjmijPowiadomienie(p.zdarzenie, `operator:${operator.nazwa}`);
  if (!w.ok) return NextResponse.json({ blad: w.blad }, { status: w.kod === "NIE_ZNALEZIONO" ? 404 : 409 });
  // Wpłata dla anulowanej płatności: 200 (operator nie ponawia), zapisana do wyjaśnienia / zwrotu, alert do nadzoru.
  return NextResponse.json({ ok: true, nowe: w.nowy, ...(w.doWyjasnienia ? { doWyjasnienia: true } : {}) });
}
