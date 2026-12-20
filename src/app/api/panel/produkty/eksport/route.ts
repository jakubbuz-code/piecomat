import { NextResponse } from "next/server";
import { bazaDostepna, db } from "@/lib/db";
import { pobierzSesje, sesjaWazna } from "@/lib/sesja";
import { szablonCsv, wierszEksportu, type TakNie } from "@/lib/produkty/import";
import { kategorieImportu } from "@/lib/produkty/importSerwer";

export const dynamic = "force-dynamic";

/**
 * Eksport urządzeń kategorii w formacie importu (CSV „;”, UTF-8 z BOM) – do poprawek w Excelu i ponownego importu.
 * Bez produktów pokazowych (demo) i bez osprzętu: ich ponowny import zamieniłby dane pokazowe w rzeczywiste.
 */
export async function GET(req: Request) {
  const s = await pobierzSesje();
  if (!s || (s.rola !== "nadzor" && s.rola !== "admin") || s.ustaw2fa || !(await sesjaWazna(s))) return NextResponse.json({ blad: "Brak dostępu." }, { status: 401 });
  if (!bazaDostepna()) return NextResponse.json({ blad: "Brak bazy danych." }, { status: 503 });
  const slug = new URL(req.url).searchParams.get("kategoria")?.trim() || "";
  const kat = (await kategorieImportu()).find((k) => k.slug === slug);
  if (!kat) return NextResponse.json({ blad: "Nie ma takiej kategorii." }, { status: 404 });
  const produkty = await db().produkt.findMany({
    where: { kategoria: { slug }, demo: false, jestOsprzetem: false },
    orderBy: [{ producent: { nazwa: "asc" } }, { model: "asc" }],
    include: { producent: true, dokumenty: { where: { rodzaj: { in: ["karta_techniczna", "dtr"] } }, orderBy: { id: "asc" } } },
  });
  const n = (d: { toNumber(): number } | null) => d?.toNumber() ?? null;
  const wiersze = produkty.map((p) => wierszEksportu({
    producent: p.producent.nazwa, model: p.model, kategoria: slug, kodProducenta: p.kodProducenta, ean: p.ean,
    mocNominalnaKw: n(p.mocNominalnaKw), mocMinKw: n(p.mocMinKw), mocMaxKw: n(p.mocMaxKw), klasaEnergetyczna: p.klasaEnergetyczna,
    listaZum: p.listaZum as TakNie, ekoprojekt: p.ekoprojekt as TakNie, wymaga3Faz: p.wymaga3Faz as TakNie, gwarancjaLata: p.gwarancjaLata,
    wymiary: p.wymiary, wagaKg: n(p.wagaKg), zasilanie: p.zasilanie, opis: p.opis, sourceUrl: p.sourceUrl,
    kartaUrl: p.dokumenty.find((d) => d.rodzaj === "karta_techniczna")?.url ?? null, dtrUrl: p.dokumenty.find((d) => d.rodzaj === "dtr")?.url ?? null,
    atrybuty: p.atrybuty && typeof p.atrybuty === "object" && !Array.isArray(p.atrybuty) ? (p.atrybuty as Record<string, unknown>) : null,
  }, kat));
  return new NextResponse(szablonCsv(kat, wiersze), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="urzadzenia-${slug}.csv"`, "Cache-Control": "no-store" },
  });
}
