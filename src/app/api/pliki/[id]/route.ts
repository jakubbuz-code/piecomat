import { NextResponse } from "next/server";
import { bazaDostepna } from "@/lib/db";
import { pobierzSesje, sesjaWazna } from "@/lib/sesja";
import { plikDlaSesji } from "@/lib/pliki/serwer";

export const dynamic = "force-dynamic";

const nieZnaleziono = () => NextResponse.json({ blad: "nie znaleziono" }, { status: 404 });

/**
 * Pliki z formularzy – tylko dla zalogowanych z uprawnieniem (instalator: swoje zapytania; nadzór: wszystkie).
 * Wyświetlenie w przeglądarce (?podglad=1) tylko dla zdjęć ze statusem zielonym; w każdym innym przypadku pobranie.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!bazaDostepna()) return nieZnaleziono();
  const s = await pobierzSesje();
  if (!s || s.ustaw2fa || !(await sesjaWazna(s))) return NextResponse.json({ blad: "zaloguj się" }, { status: 401 });
  const { id } = await params;
  if (!/^[a-z0-9]{20,40}$/.test(id)) return nieZnaleziono();
  const podglad = new URL(req.url).searchParams.get("podglad") === "1";
  let w: Awaited<ReturnType<typeof plikDlaSesji>>;
  try { w = await plikDlaSesji(id, s, podglad); } catch { return nieZnaleziono(); }
  if (!w) return nieZnaleziono();
  const nazwa = encodeURIComponent(w.plik.nazwa);
  return new NextResponse(new Uint8Array(w.bajty), {
    headers: {
      "content-type": w.inline ? w.plik.typ : "application/octet-stream",
      "content-disposition": `${w.inline ? "inline" : "attachment"}; filename="plik"; filename*=UTF-8''${nazwa}`,
      "content-length": String(w.bajty.length),
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; img-src 'self'; sandbox",
      "cache-control": "private, no-store",
      "cross-origin-resource-policy": "same-origin",
    },
  });
}
