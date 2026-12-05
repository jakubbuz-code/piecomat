import { NextResponse } from "next/server";
import { bazaDostepna, db } from "@/lib/db";
import { zapytanieZTokenu } from "@/lib/pliki/token";
import { ZDJECIA_LICZONE, przygotujPlik, zapiszSprawdzony } from "@/lib/pliki/serwer";
import { LIMIT_ZDJECIA, MAKS_PLIKOW_ZAPYTANIA, TYPY_ZDJEC } from "@/lib/pliki/sygnatury";

export const dynamic = "force-dynamic";

const blad = (b: string, status = 400) => NextResponse.json({ blad: b }, { status });

/** Dosłanie zdjęcia do zapytania (sekcja 11). Jeden plik na żądanie; autoryzacja tokenem z linku w potwierdzeniu. */
export async function POST(req: Request) {
  if (!bazaDostepna()) return blad("Przesyłanie plików jest teraz niedostępne.", 503);
  const dlugosc = Number(req.headers.get("content-length") ?? "0");
  if (!dlugosc || dlugosc > LIMIT_ZDJECIA + 64 * 1024) return blad("Plik jest za duży (maks. 10 MB).", 413);
  let f: FormData;
  try { f = await req.formData(); } catch { return blad("Niepoprawne dane formularza."); }
  const token = f.get("t");
  const zapytanieId = await zapytanieZTokenu(typeof token === "string" ? token : null);
  if (!zapytanieId) return blad("Link do przesyłania zdjęć jest nieważny lub wygasł.", 403);
  const plik = f.get("plik");
  if (!(plik instanceof File)) return blad("Wybierz plik.");

  // Pełne sprawdzenie pliku przed transakcją (czytanie bajtów nie trzyma blokady).
  const p = await przygotujPlik(plik, { dozwolone: TYPY_ZDJEC, maksBajtow: LIMIT_ZDJECIA });
  if (!p.ok) return blad(p.blad, 422);

  // Limit plików liczony w transakcji z blokadą wiersza zapytania (równoległe przesyłanie nie przekroczy limitu); usunięte (RODO) się nie liczą.
  const w = await db().$transaction(async (tx): Promise<{ ok: true; id: string } | { ok: false; blad: string; status: number }> => {
    const zablokowane = await tx.$queryRaw<{ id: string; zanonimizowano: Date | null }[]>`SELECT id, zanonimizowano FROM "Zapytanie" WHERE id = ${zapytanieId!} FOR UPDATE`;
    const z = zablokowane[0];
    if (!z || z.zanonimizowano) return { ok: false, blad: "Link do przesyłania zdjęć jest nieważny lub wygasł.", status: 403 };
    // Limit dotyczy zdjęć – dokumenty wniosku o dotację mają osobny limit (MAKS_DOKUMENTOW_WNIOSKU).
    const ile = await tx.plik.count({ where: { zapytanieId: z.id, ...ZDJECIA_LICZONE } });
    if (ile >= MAKS_PLIKOW_ZAPYTANIA) return { ok: false, blad: `Do zapytania można dodać maksymalnie ${MAKS_PLIKOW_ZAPYTANIA} plików.`, status: 409 };
    const zapis = await zapiszSprawdzony({ plik: p.plik, rodzaj: "zdjecie", zapytanieId: z.id, tx });
    await tx.logAudytu.create({ data: { akcja: "zapytanie.plik", obiekt: "Zapytanie", obiektId: z.id, zmiany: { kto: "klient", plikId: zapis.id } } });
    return { ok: true, id: zapis.id };
  });
  if (!w.ok) return blad(w.blad, w.status);
  return NextResponse.json({ ok: true, id: w.id });
}
