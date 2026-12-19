import { NextResponse } from "next/server";
import { bazaDostepna, db } from "@/lib/db";
import { pobierzSesje } from "@/lib/sesja";
import { pdfFaktury } from "@/lib/pdf/faktura";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** PDF faktury: nadzór – każda; instalator – tylko własne, wystawione (nie robocze). */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await pobierzSesje();
  if (!s || s.ustaw2fa) return NextResponse.json({ blad: "brak dostępu" }, { status: 401 });
  if (!bazaDostepna()) return NextResponse.json({ blad: "brak bazy danych" }, { status: 503 });
  const { id } = await params;
  const f = await db().faktura.findUnique({ where: { id } });
  const nadzor = s.rola === "nadzor" || s.rola === "admin";
  const wlasna = s.rola === "instalator" && f?.instalatorId === s.instalatorId && f?.status !== "ROBOCZA";
  if (!f || (!nadzor && !wlasna)) return NextResponse.json({ blad: "nie znaleziono" }, { status: 404 });
  const pdf = await pdfFaktury(f);
  const nazwa = (f.numer ?? `robocza-${f.id}`).replace(/[^\w-]+/g, "-");
  return new NextResponse(Buffer.from(pdf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="piecomat-faktura-${nazwa}.pdf"`, "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
  });
}
