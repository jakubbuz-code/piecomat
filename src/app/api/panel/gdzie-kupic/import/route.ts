import { NextResponse } from "next/server";
import { bazaDostepna } from "@/lib/db";
import { pobierzSesje, sesjaWazna } from "@/lib/sesja";
import { importujPlik, LIMIT_FEEDU } from "@/lib/gdzieKupic/serwer";

export const dynamic = "force-dynamic";

const blad = (b: string, status = 400) => NextResponse.json({ blad: b }, { status });

/** Wczytanie feedu sklepu (XML Ceneo / Google albo CSV) – tylko nadzór / admin. Trasa, bo akcje serwera mają limit 1 MB. */
export async function POST(req: Request) {
  const s = await pobierzSesje();
  if (!s || (s.rola !== "nadzor" && s.rola !== "admin") || s.ustaw2fa || !(await sesjaWazna(s))) return blad("Brak dostępu.", 401);
  const origin = req.headers.get("origin");
  if (origin && origin !== new URL(req.url).origin) return blad("Niedozwolone źródło żądania.", 403);
  if (!bazaDostepna()) return blad("Brak bazy danych.", 503);
  const dlugosc = Number(req.headers.get("content-length") ?? "0");
  if (!dlugosc || dlugosc > LIMIT_FEEDU + 64 * 1024) return blad(`Plik jest za duży (maks. ${LIMIT_FEEDU / 1024 / 1024} MB).`, 413);
  let f: FormData;
  try { f = await req.formData(); } catch { return blad("Niepoprawne dane formularza."); }
  const zrodloId = f.get("zrodloId");
  const plik = f.get("plik");
  if (typeof zrodloId !== "string" || !/^[a-z0-9]{10,40}$/.test(zrodloId)) return blad("Niepoprawne źródło.");
  if (!(plik instanceof File) || plik.size === 0) return blad("Wybierz plik feedu.");
  const w = await importujPlik(zrodloId, new Uint8Array(await plik.arrayBuffer()), plik.name, s.email);
  if (!w.ok) return blad(w.blad, 422);
  return NextResponse.json(w);
}
