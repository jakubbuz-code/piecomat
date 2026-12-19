import { NextResponse } from "next/server";
import { bazaDostepna, db } from "@/lib/db";
import { pobierzSesje, sesjaWazna } from "@/lib/sesja";
import { jestNagraniemAtrapy, operatorPolaczen } from "@/lib/centralka/operator";
import { cichyWav } from "@/lib/centralka/nagrania";

export const dynamic = "force-dynamic";

const nieZnaleziono = () => NextResponse.json({ blad: "nie znaleziono" }, { status: 404 });

/**
 * Odsłuch nagrania rozmowy pomostowej: nadzór – wszystkie, instalator – tylko połączenia własnej firmy.
 * Nagranie u operatora (https) – przekierowanie; atrapa operatora – sekunda ciszy (dane pokazowe). Każdy odsłuch w logu audytu.
 */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!bazaDostepna()) return nieZnaleziono();
  const s = await pobierzSesje();
  if (!s || s.ustaw2fa || !(await sesjaWazna(s))) return NextResponse.json({ blad: "zaloguj się" }, { status: 401 });
  const { id } = await params;
  if (!/^[a-z0-9]{20,40}$/.test(id)) return nieZnaleziono();
  const pol = await db().polaczenieTelefoniczne.findUnique({ where: { id }, select: { id: true, zapytanieId: true, instalatorId: true, nagranieUrl: true } });
  if (!pol?.nagranieUrl) return nieZnaleziono();
  const nadzor = s.rola === "nadzor" || s.rola === "admin";
  if (!nadzor && !(s.rola === "instalator" && s.instalatorId === pol.instalatorId)) return nieZnaleziono();
  await db().logAudytu.create({ data: { akcja: "pomostowe.odsluch", obiekt: "Zapytanie", obiektId: pol.zapytanieId, zmiany: { kto: s.email, polaczenieId: pol.id } } });
  const naglowki = { "cache-control": "private, no-store", "x-content-type-options": "nosniff" };
  if (jestNagraniemAtrapy(pol.nagranieUrl)) {
    if (!operatorPolaczen().atrapa) return nieZnaleziono();
    const wav = cichyWav();
    return new NextResponse(new Uint8Array(wav), { headers: { ...naglowki, "content-type": "audio/wav", "content-length": String(wav.length) } });
  }
  if (!pol.nagranieUrl.startsWith("https://")) return nieZnaleziono();
  return NextResponse.redirect(pol.nagranieUrl, { status: 302, headers: naglowki });
}
