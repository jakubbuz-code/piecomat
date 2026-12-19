import { NextResponse } from "next/server";
import { bazaDostepna } from "@/lib/db";
import { wojewodztwa } from "@/lib/demo/regiony";
import { kategorie } from "@/lib/demo/katalog";
import { poleZgloszenia, schematZgloszenia, MAKS_CERTYFIKATOW } from "@/lib/instalatorzy/zgloszenie";
import { zarejestrujInstalatora } from "@/lib/instalatorzy/serwer";
import { LIMIT_DOKUMENTU, MB } from "@/lib/pliki/sygnatury";
import { adresKlienta } from "@/lib/ip";

export const dynamic = "force-dynamic";

const schemat = schematZgloszenia({ wojewodztwa: wojewodztwa.map((w) => w.id), kategorie: kategorie.map((k) => k.slug) });
// Polisa OC + certyfikaty po 4 MB, z zapasem na pola formularza; reverse proxy przepuszcza do 20 MB.
const LIMIT_ZADANIA = 19 * MB;

/** Zgłoszenie firmy instalatorskiej (sekcja 12). Konto aktywuje nadzór po ręcznej weryfikacji. */
export async function POST(req: Request) {
  const dl = Number(req.headers.get("content-length") ?? "0");
  if (!dl || dl > LIMIT_ZADANIA) return NextResponse.json({ blad: `Pliki są za duże (razem maks. 19 MB, każdy do ${LIMIT_DOKUMENTU / MB} MB).` }, { status: 413 });
  let f: FormData;
  try { f = await req.formData(); } catch { return NextResponse.json({ blad: "Niepoprawne dane formularza." }, { status: 400 }); }
  // Honeypot: udajemy sukces.
  if (typeof f.get("strona") === "string" && f.get("strona") !== "") return NextResponse.json({ ok: true });

  const plikiCert = f.getAll("certPlik").map((p) => (p instanceof File && p.size > 0 ? p : null));
  const surowe = poleZgloszenia(f, (i) => !!plikiCert[i]);
  if (surowe.certyfikaty.length > MAKS_CERTYFIKATOW) return NextResponse.json({ blad: `Maksymalnie ${MAKS_CERTYFIKATOW} uprawnień.` }, { status: 422 });
  const w = schemat.safeParse(surowe);
  if (!w.success) {
    const bledy: Record<string, string> = {};
    for (const i of w.error.issues) bledy[String(i.path[0])] ??= i.message;
    return NextResponse.json({ blad: "Popraw zaznaczone pola.", bledy }, { status: 422 });
  }
  if (!bazaDostepna()) return NextResponse.json({ ok: true, demo: true });

  const oc = f.get("ocPlik");
  const ip = adresKlienta(req.headers); // X-Real-IP z naszego nginx; brak → wspólny limit globalny
  const r = await zarejestrujInstalatora(w.data, { oc: oc instanceof File && oc.size > 0 ? oc : null, certyfikaty: surowe.indeksyCertyfikatow.map((i) => plikiCert[i] ?? null) }, ip);
  if (!r.ok) return NextResponse.json({ blad: r.blad }, { status: r.status ?? 422 });
  return NextResponse.json({ ok: true });
}
