import { NextResponse } from "next/server";
import { bazaDostepna, db } from "@/lib/db";
import { pobierzSesje } from "@/lib/sesja";
import { doCsv } from "@/lib/raporty/csv";
import { RODZAJE_ZESTAWIEN, raportZapytan, zakresDat, zestawienie, type RodzajZestawienia } from "@/lib/raporty/agregacje";
import { lejek } from "@/lib/sciezka/lejek";
import { liczbyEtapow } from "@/lib/sciezka/serwer";

export const dynamic = "force-dynamic";

/** Zestawienia 15h w CSV: per województwo / powiat / kategoria / źródło oraz konwersja ścieżki. Bez danych osobowych. */
export async function GET(req: Request) {
  const s = await pobierzSesje();
  if (!s || (s.rola !== "nadzor" && s.rola !== "admin") || s.ustaw2fa) return NextResponse.json({ blad: "brak dostępu" }, { status: 401 });
  if (!bazaDostepna()) return NextResponse.json({ blad: "brak bazy danych" }, { status: 503 });
  const u = new URL(req.url);
  const rodzaj = u.searchParams.get("rodzaj") ?? "";
  if (!(RODZAJE_ZESTAWIEN as readonly string[]).includes(rodzaj)) return NextResponse.json({ blad: "nieznane zestawienie" }, { status: 400 });
  const z = zakresDat(u.searchParams.get("od") ?? undefined, u.searchParams.get("do") ?? undefined);
  const lista = await db().zapytanie.findMany({ where: { utworzono: { gte: z.od, lt: z.doWyl } }, select: { wojewodztwo: true, powiat: true, kategoria: true, zrodlo: true, status: true }, take: 100_000 });
  const t = zestawienie(rodzaj as RodzajZestawienia, raportZapytan(lista), lejek(await liczbyEtapow(z.od, z.doWyl)));
  await db().logAudytu.create({ data: { akcja: "raport.eksport", obiekt: "Raport", obiektId: rodzaj, zmiany: { kto: s.email, od: z.odS, do: z.doS, wierszy: t.wiersze.length } } });
  return new NextResponse(doCsv(t.naglowki, t.wiersze), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="piecomat-${rodzaj}-${z.odS}_${z.doS}.csv"`, "Cache-Control": "no-store" } });
}
