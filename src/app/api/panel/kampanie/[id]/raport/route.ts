import { NextResponse } from "next/server";
import { bazaDostepna, db } from "@/lib/db";
import { pobierzSesje } from "@/lib/sesja";
import { doCsv } from "@/lib/raporty/csv";
import { raportKampanii } from "@/lib/reklamy/baza";
import { SLOTY, type IdSlotu } from "@/lib/reklamy/sloty";

export const dynamic = "force-dynamic";

/** Raport dla reklamodawcy (15g): dzień, wyświetlenia, kliknięcia – CSV. Liczniki zbiorcze, bez danych osobowych. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await pobierzSesje();
  if (!s || s.ustaw2fa || (s.rola !== "nadzor" && s.rola !== "admin")) return NextResponse.json({ blad: "brak dostępu" }, { status: 401 });
  if (!bazaDostepna()) return NextResponse.json({ blad: "brak bazy danych" }, { status: 503 });
  const { id } = await params;
  const k = await db().kampaniaReklamowa.findUnique({ where: { id } });
  if (!k) return NextResponse.json({ blad: "nie znaleziono" }, { status: 404 });
  const { dni, suma } = await raportKampanii(db(), id);
  const slot = SLOTY[k.slot as IdSlotu]?.nazwa ?? k.slot;
  const wiersze: unknown[][] = dni.map((d) => [k.nazwa, k.reklamodawca, slot, d.dzien.toISOString().slice(0, 10), d.wyswietlenia, d.klikniecia]);
  wiersze.push([k.nazwa, k.reklamodawca, slot, "RAZEM", suma.wyswietlenia, suma.klikniecia]);
  await db().logAudytu.create({ data: { akcja: "kampania.raport", obiekt: "KampaniaReklamowa", obiektId: id, zmiany: { kto: s.email } } });
  const csv = doCsv(["Kampania", "Reklamodawca", "Slot", "Dzień", "Wyświetlenia", "Kliknięcia"], wiersze);
  return new NextResponse(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="raport-kampanii-${id}.csv"` } });
}
