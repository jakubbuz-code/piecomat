import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { bazaDostepna } from "@/lib/db";
import { przetworzKolejke } from "@/lib/leady/przyjmij";
import { zaleznosciProdukcyjne } from "@/lib/leady/serwer";

export const dynamic = "force-dynamic";

/** Przetwarzanie kolejki wysyłek. Wywołuj z crona hostingu co minutę: `curl -H "Authorization: Bearer $CRON_SECRET" …/api/cron/kolejka`. */
export async function POST(req: Request) {
  const sekret = process.env.CRON_SECRET ?? "";
  const otrzymany = (req.headers.get("authorization") ?? "").replace(/^Bearer /, "");
  const ok = sekret.length >= 16 && otrzymany.length === sekret.length && timingSafeEqual(Buffer.from(otrzymany), Buffer.from(sekret));
  if (!ok) return NextResponse.json({ blad: "brak autoryzacji" }, { status: 401 });
  if (!bazaDostepna()) return NextResponse.json({ blad: "brak bazy danych" }, { status: 503 });
  const wyniki = await przetworzKolejke(zaleznosciProdukcyjne());
  return NextResponse.json({ przetworzono: wyniki.length, statusy: wyniki.map((w) => w.status) });
}
