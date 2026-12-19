import { NextResponse } from "next/server";
import { z } from "zod";
import { bazaDostepna } from "@/lib/db";
import { pobierzSesje, sesjaWazna } from "@/lib/sesja";
import { LIMIT_CENNIKA, wczytajCennik } from "@/lib/hurtownie/serwer";
import { polnocWarszawy } from "@/lib/strefaCzasowa";

export const dynamic = "force-dynamic";

const blad = (b: string, status = 400) => NextResponse.json({ blad: b }, { status });

const pola = z.object({
  hurtowniaId: z.string().min(1).max(40),
  profilId: z.string().min(1, "Wybierz profil mapowania.").max(40),
  obowiazujeOd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Podaj datę obowiązywania cen."),
});

/**
 * Wczytanie cennika hurtowni (CSV) do podglądu – tylko nadzór / admin.
 * Trasa zamiast akcji serwera, bo akcje mają limit treści 1 MB, a cennik może mieć do 5 MB.
 */
export async function POST(req: Request) {
  const s = await pobierzSesje();
  if (!s || (s.rola !== "nadzor" && s.rola !== "admin") || s.ustaw2fa || !(await sesjaWazna(s))) return blad("Brak dostępu.", 401);
  // Ochrona przed CSRF: żądanie tylko z tej samej witryny.
  const origin = req.headers.get("origin");
  if (origin && origin !== new URL(req.url).origin) return blad("Niedozwolone źródło żądania.", 403);
  if (!bazaDostepna()) return blad("Brak bazy danych.", 503);
  const dlugosc = Number(req.headers.get("content-length") ?? "0");
  if (!dlugosc || dlugosc > LIMIT_CENNIKA + 64 * 1024) return blad(`Plik jest za duży (maks. ${LIMIT_CENNIKA / 1024 / 1024} MB).`, 413);
  let f: FormData;
  try { f = await req.formData(); } catch { return blad("Niepoprawne dane formularza."); }
  const p = pola.safeParse({ hurtowniaId: f.get("hurtowniaId"), profilId: f.get("profilId"), obowiazujeOd: f.get("obowiazujeOd") });
  if (!p.success) return blad(p.error.issues[0]?.message ?? "Niepoprawne dane.");
  const plik = f.get("plik");
  if (!(plik instanceof File) || plik.size === 0) return blad("Wybierz plik CSV.");
  const od = polnocWarszawy(p.data.obowiazujeOd); // północ w czasie polskim, niezależnie od strefy serwera
  if (!od) return blad("Niepoprawna data.");
  const w = await wczytajCennik({ plik, hurtowniaId: p.data.hurtowniaId, profilId: p.data.profilId, obowiazujeOd: od, sesja: s });
  if (!w.ok) return blad(w.blad, 422);
  return NextResponse.json({ ok: true, id: w.id });
}
