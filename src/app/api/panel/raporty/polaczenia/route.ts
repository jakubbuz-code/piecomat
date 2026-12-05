import { NextResponse } from "next/server";
import { bazaDostepna, db } from "@/lib/db";
import { pobierzSesje } from "@/lib/sesja";
import { doCsv } from "@/lib/raporty/csv";
import { zakresDat } from "@/lib/raporty/agregacje";
import { ETYKIETY_POLACZENIA } from "@/lib/centralka/zdarzenia";

export const dynamic = "force-dynamic";

/** Eksport CSV połączeń centralki (15j → 15h). Bez numerów telefonów i danych klienta. */
export async function GET(req: Request) {
  const s = await pobierzSesje();
  if (!s || s.ustaw2fa || (s.rola !== "nadzor" && s.rola !== "admin")) return NextResponse.json({ blad: "brak dostępu" }, { status: 401 });
  if (!bazaDostepna()) return NextResponse.json({ blad: "brak bazy danych" }, { status: 503 });
  const u = new URL(req.url);
  const z = zakresDat(u.searchParams.get("od") ?? undefined, u.searchParams.get("do") ?? undefined);
  const lista = await db().polaczenieTelefoniczne.findMany({
    where: { rozpoczeto: { gte: z.od, lt: z.doWyl } }, orderBy: { rozpoczeto: "asc" }, take: 50_000,
    include: { zapytanie: { select: { numer: true, przyjeto: true } }, instalator: { select: { nazwa: true } } },
  });
  const wiersze = lista.map((p) => [
    p.zapytanie.numer, p.instalator.nazwa, p.kto, p.kierunek === "z_panelu" ? "z panelu" : "numer pośredniczący", p.rozpoczeto,
    ETYKIETY_POLACZENIA[p.status], p.odebrane ? "tak" : "nie", p.czasSekund ?? "", p.nagrywane ? "tak" : "nie", p.operator, p.demo ? "tak" : "nie",
  ]);
  await db().logAudytu.create({ data: { akcja: "raport.eksport.polaczenia", obiekt: "PolaczenieTelefoniczne", zmiany: { kto: s.email, od: z.odS, do: z.doS, wierszy: wiersze.length } } });
  const csv = doCsv(["Zapytanie", "Firma", "Kto", "Rodzaj", "Rozpoczęto", "Status", "Odebrane", "Czas (s)", "Nagrywane", "Operator", "Demo"], wiersze);
  return new NextResponse(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="polaczenia-${z.odS}-${z.doS}.csv"` } });
}
