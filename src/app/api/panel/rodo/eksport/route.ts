import { NextResponse } from "next/server";
import { bazaDostepna } from "@/lib/db";
import { pobierzSesje } from "@/lib/sesja";
import { eksportDanych } from "@/lib/rodo/serwer";

export const dynamic = "force-dynamic";

/** Eksport danych osoby (POST, żeby telefon/e-mail nie trafiał do adresu URL i logów serwera). */
export async function POST(req: Request) {
  const s = await pobierzSesje();
  if (!s || (s.rola !== "nadzor" && s.rola !== "admin") || s.ustaw2fa) return NextResponse.json({ blad: "brak dostępu" }, { status: 401 });
  if (!bazaDostepna()) return NextResponse.json({ blad: "brak bazy danych" }, { status: 503 });
  const f = await req.formData();
  const dane = await eksportDanych(String(f.get("q") ?? ""), s.email);
  return new NextResponse(JSON.stringify(dane, null, 2), {
    headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="piecomat-dane-osoby-${new Date().toISOString().slice(0, 10)}.json"`, "Cache-Control": "no-store" },
  });
}
