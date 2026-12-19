import { NextResponse } from "next/server";
import { bazaDostepna, db } from "@/lib/db";
import { pobierzSesje } from "@/lib/sesja";
import { czytajZDysku } from "@/lib/pliki/katalog";
import { TYPY_PODGLADU, type TypPliku } from "@/lib/pliki/sygnatury";
import { kampaniaPubliczna } from "@/lib/reklamy/baza";

export const dynamic = "force-dynamic";

const nie = () => NextResponse.json({ blad: "nie znaleziono" }, { status: 404 });

/** Kreacja reklamy: publicznie tylko dla aktywnej, zaakceptowanej kampanii; nadzór i admin widzą podgląd każdej. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!bazaDostepna()) return nie();
  const { id } = await params;
  if (!/^[a-z0-9]{20,40}$/.test(id)) return nie();
  let k = await kampaniaPubliczna(db(), id);
  const publiczna = !!k;
  if (!k) {
    const s = await pobierzSesje();
    if (s && !s.ustaw2fa && (s.rola === "nadzor" || s.rola === "admin")) k = await db().kampaniaReklamowa.findUnique({ where: { id }, include: { kreacja: true } });
  }
  const p = k?.kreacja;
  if (!p || p.usunieto || !TYPY_PODGLADU.includes(p.typ as TypPliku)) return nie();
  let bajty: Buffer;
  try { bajty = await czytajZDysku(p.klucz); } catch { return nie(); }
  return new NextResponse(new Uint8Array(bajty), {
    headers: {
      "content-type": p.typ, "content-length": String(bajty.length), "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; sandbox",
      // Podgląd niezaakceptowanej kreacji (sesja nadzoru) nie może trafić do współdzielonych pamięci podręcznych.
      "cache-control": publiczna ? "public, max-age=300" : "private, no-store", "cross-origin-resource-policy": "same-origin",
    },
  });
}
