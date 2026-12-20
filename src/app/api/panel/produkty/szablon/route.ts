import { NextResponse } from "next/server";
import { bazaDostepna } from "@/lib/db";
import { pobierzSesje, sesjaWazna } from "@/lib/sesja";
import { szablonCsv } from "@/lib/produkty/import";
import { kategorieImportu } from "@/lib/produkty/importSerwer";

export const dynamic = "force-dynamic";

/** Szablon CSV importu urządzeń (separator „;”, UTF-8 z BOM) – kolumny podstawowe + atrybuty wybranej kategorii. */
export async function GET(req: Request) {
  const s = await pobierzSesje();
  if (!s || (s.rola !== "nadzor" && s.rola !== "admin") || s.ustaw2fa || !(await sesjaWazna(s))) return NextResponse.json({ blad: "Brak dostępu." }, { status: 401 });
  const slug = new URL(req.url).searchParams.get("kategoria")?.trim() || "";
  let kat = null;
  if (slug) {
    if (!bazaDostepna()) return NextResponse.json({ blad: "Brak bazy danych." }, { status: 503 });
    kat = (await kategorieImportu()).find((k) => k.slug === slug) ?? null;
    if (!kat) return NextResponse.json({ blad: "Nie ma takiej kategorii." }, { status: 404 });
  }
  const nazwa = `import-urzadzen${kat ? "-" + kat.slug : ""}.csv`;
  return new NextResponse(szablonCsv(kat), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${nazwa}"`, "Cache-Control": "no-store" },
  });
}
