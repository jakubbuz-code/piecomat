import { NextResponse } from "next/server";
import { bazaDostepna, db } from "@/lib/db";
import { pobierzSesje } from "@/lib/sesja";
import { doCsv } from "@/lib/raporty/csv";
import { zakresDat, zrodloRuchu } from "@/lib/raporty/agregacje";
import { ETYKIETY_STATUSU } from "@/lib/zapytania/przejscia";

export const dynamic = "force-dynamic";

/** Eksport CSV zapytań do raportów (15h). Bez danych osobowych klienta (imię, telefon, e-mail). */
export async function GET(req: Request) {
  const s = await pobierzSesje();
  if (!s || s.ustaw2fa || (s.rola !== "nadzor" && s.rola !== "admin")) return NextResponse.json({ blad: "brak dostępu" }, { status: 401 });
  if (!bazaDostepna()) return NextResponse.json({ blad: "brak bazy danych" }, { status: 503 });
  const u = new URL(req.url);
  const z = zakresDat(u.searchParams.get("od") ?? undefined, u.searchParams.get("do") ?? undefined);
  const lista = await db().zapytanie.findMany({
    where: { utworzono: { gte: z.od, lt: z.doWyl } }, orderBy: { utworzono: "asc" }, take: 50_000,
    include: { instalator: { select: { nazwa: true } }, zgloszenie: { select: { status: true } }, przydzialy: { select: { przydzielono: true, zakonczono: true, wynik: true } } },
  });
  const wiersze = lista.map((q) => {
    const przyj = q.przydzialy.find((p) => p.wynik === "PRZYJETY" && p.zakonczono);
    return [
      q.numer, q.utworzono, q.wojewodztwo, q.powiat, q.kodPocztowy, q.kategoria, q.produktSlug, q.wersja, zrodloRuchu(q.zrodlo),
      ETYKIETY_STATUSU[q.status], q.instalator?.nazwa ?? "", q.przyjeto,
      przyj ? Math.round((przyj.zakonczono!.getTime() - przyj.przydzielono.getTime()) / 60_000) : "",
      q.przydzialy.length, q.zgloszenie?.status.toLowerCase() ?? "",
    ];
  });
  await db().logAudytu.create({ data: { akcja: "raport.eksport", obiekt: "Zapytanie", zmiany: { kto: s.email, od: z.odS, do: z.doS, wierszy: wiersze.length } } });
  const csv = doCsv(["numer", "utworzono", "wojewodztwo", "powiat", "kod_pocztowy", "kategoria", "produkt", "wersja", "zrodlo", "status", "instalator", "przyjeto", "minuty_do_przyjecia", "liczba_przydzialow", "zgloszenie_niepoprawne"], wiersze);
  return new NextResponse(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="piecomat-zapytania-${z.odS}_${z.doS}.csv"`, "Cache-Control": "no-store" } });
}
