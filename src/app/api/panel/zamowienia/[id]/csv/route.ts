import { NextResponse } from "next/server";
import { bazaDostepna, db } from "@/lib/db";
import { pobierzSesje, sesjaWazna } from "@/lib/sesja";
import { csvZamowienia } from "@/lib/hurtownie/zamowienia";
import { zamowienieZPozycjami } from "@/lib/hurtownie/zamowieniaSerwer";

export const dynamic = "force-dynamic";

/** Eksport CSV zamówienia dla hurtowni (nadzór / admin). */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await pobierzSesje();
  if (!s || (s.rola !== "nadzor" && s.rola !== "admin") || s.ustaw2fa || !(await sesjaWazna(s))) return NextResponse.json({ blad: "brak dostępu" }, { status: 401 });
  if (!bazaDostepna()) return NextResponse.json({ blad: "brak bazy danych" }, { status: 503 });
  const { id } = await params;
  const z = await zamowienieZPozycjami(id);
  if (!z) return NextResponse.json({ blad: "nie znaleziono" }, { status: 404 });
  await db().logAudytu.create({ data: { akcja: "zamowienieHurtowni.eksportCsv", obiekt: "ZamowienieHurtowni", obiektId: z.id, uzytkownikId: s.uid, zmiany: { kto: s.email } } });
  return new NextResponse(csvZamowienia({ numer: z.numer, pozycje: z.pozycjeNowe }), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${z.numer}.csv"`, "Cache-Control": "no-store" },
  });
}
