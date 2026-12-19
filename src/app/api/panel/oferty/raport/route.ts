import { NextResponse } from "next/server";
import { bazaDostepna, db } from "@/lib/db";
import { pobierzSesje } from "@/lib/sesja";
import { doCsv } from "@/lib/raporty/csv";
import { zakresDat } from "@/lib/raporty/agregacje";

export const dynamic = "force-dynamic";

/** Raport dla partnerów ofert dodatkowych (15g/15f): zapytania przekazane partnerowi dziennie. Bez danych osobowych. */
export async function GET(req: Request) {
  const s = await pobierzSesje();
  if (!s || s.ustaw2fa || (s.rola !== "nadzor" && s.rola !== "admin")) return NextResponse.json({ blad: "brak dostępu" }, { status: 401 });
  if (!bazaDostepna()) return NextResponse.json({ blad: "brak bazy danych" }, { status: 503 });
  const u = new URL(req.url);
  const z = zakresDat(u.searchParams.get("od") ?? undefined, u.searchParams.get("do") ?? undefined);
  const lista = await db().zgloszenieOferty.findMany({ where: { utworzono: { gte: z.od, lt: z.doWyl } }, select: { utworzono: true, status: true, kategoria: { select: { nazwa: true, partner: true } } } });
  const grupy = new Map<string, { oferta: string; partner: string; dzien: string; wszystkie: number; przekazane: number }>();
  for (const x of lista) {
    const dzien = x.utworzono.toISOString().slice(0, 10);
    const klucz = `${x.kategoria.nazwa}|${dzien}`;
    const g = grupy.get(klucz) ?? { oferta: x.kategoria.nazwa, partner: x.kategoria.partner ?? "", dzien, wszystkie: 0, przekazane: 0 };
    g.wszystkie++;
    if (x.status !== "BLAD" && x.status !== "W_KOLEJCE") g.przekazane++;
    grupy.set(klucz, g);
  }
  const wiersze = [...grupy.values()].sort((a, b) => a.dzien.localeCompare(b.dzien) || a.oferta.localeCompare(b.oferta)).map((g) => [g.oferta, g.partner, g.dzien, g.wszystkie, g.przekazane]);
  await db().logAudytu.create({ data: { akcja: "raport.eksport.oferty", obiekt: "ZgloszenieOferty", zmiany: { kto: s.email, od: z.odS, do: z.doS } } });
  const csv = doCsv(["Oferta", "Partner", "Dzień", "Zgłoszenia", "Przekazane partnerowi (w tym atrapa)"], wiersze);
  return new NextResponse(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="oferty-${z.odS}-${z.doS}.csv"` } });
}
