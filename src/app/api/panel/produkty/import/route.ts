import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { bazaDostepna } from "@/lib/db";
import { pobierzSesje, sesjaWazna } from "@/lib/sesja";
import { przygotujImportZBajtow, type PozycjaImportu } from "@/lib/produkty/import";
import { kontekstImportu, LIMIT_PLIKU_IMPORTU, zapiszImport } from "@/lib/produkty/importSerwer";

export const dynamic = "force-dynamic";

const blad = (b: string, status = 400) => NextResponse.json({ blad: b }, { status });

/** Pozycja raportu w odpowiedzi (bez pełnego opisu – podgląd ma być lekki). */
const doPodgladu = (p: PozycjaImportu) => ({
  wiersz: p.wiersz, akcja: p.akcja, slug: p.slug, dopasowanoPo: p.dopasowanoPo, ostrzezenia: p.ostrzezenia,
  producent: p.dane.producent, model: p.dane.model, kategoria: p.dane.kategoria, ean: p.dane.ean, kodProducenta: p.dane.kodProducenta,
  mocNominalnaKw: p.dane.mocNominalnaKw, zrodlo: p.dane.sourceUrl, atrybuty: Object.values(p.dane.atrybuty).filter((v) => v != null).length, dokumenty: p.dane.dokumenty.length,
});

/**
 * Masowy import urządzeń z CSV – tylko nadzór / admin.
 * tryb=podglad: tryb próbny, nic nie zapisuje; tryb=import: zapis (wiersze z błędami pomijane), status „do weryfikacji”.
 * Trasa zamiast akcji serwera, bo akcje mają limit treści 1 MB.
 */
export async function POST(req: Request) {
  const s = await pobierzSesje();
  if (!s || (s.rola !== "nadzor" && s.rola !== "admin") || s.ustaw2fa || !(await sesjaWazna(s))) return blad("Brak dostępu.", 401);
  const origin = req.headers.get("origin");
  if (origin && origin !== new URL(req.url).origin) return blad("Niedozwolone źródło żądania.", 403);
  if (!bazaDostepna()) return blad("Brak bazy danych.", 503);
  const dlugosc = Number(req.headers.get("content-length") ?? "0");
  if (!dlugosc || dlugosc > LIMIT_PLIKU_IMPORTU + 64 * 1024) return blad(`Plik jest za duży (maks. ${LIMIT_PLIKU_IMPORTU / 1024 / 1024} MB).`, 413);
  let f: FormData;
  try { f = await req.formData(); } catch { return blad("Niepoprawne dane formularza."); }
  const tryb = f.get("tryb") === "import" ? "import" : "podglad";
  const plik = f.get("plik");
  if (!(plik instanceof File) || plik.size === 0) return blad("Wybierz plik CSV.");
  if (plik.size > LIMIT_PLIKU_IMPORTU) return blad("Plik jest za duży.", 413);
  const ctx = await kontekstImportu();
  const raport = przygotujImportZBajtow(new Uint8Array(await plik.arrayBuffer()), ctx);
  if (raport.bladPliku) return blad(raport.bladPliku, 422);
  const podsumowanie = {
    nowe: raport.nowe.map(doPodgladu), aktualizowane: raport.aktualizowane.map(doPodgladu), bledy: raport.bledy,
    nieznaneKolumny: raport.nieznaneKolumny, kodowanie: raport.kodowanie, separator: raport.separator,
  };
  if (tryb === "podglad") return NextResponse.json({ ok: true, tryb, ...podsumowanie });
  if (!raport.nowe.length && !raport.aktualizowane.length) return blad("Brak poprawnych wierszy do importu.", 422);
  try {
    const w = await zapiszImport(raport, ctx, { uid: s.uid, email: s.email }, plik.name.slice(0, 200));
    revalidatePath("/panel/produkty");
    revalidatePath("/produkty", "layout");
    return NextResponse.json({ ok: true, tryb, zapisano: w, ...podsumowanie });
  } catch (e) {
    const kod = (e as { code?: string }).code;
    if (kod === "P2002") return blad("Konflikt unikalności (EAN albo adres produktu) – ktoś zmienił produkty w trakcie. Wczytaj podgląd ponownie.", 409);
    throw e;
  }
}
