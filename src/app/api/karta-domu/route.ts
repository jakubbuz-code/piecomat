import { NextResponse } from "next/server";
import { adresKlienta } from "@/lib/ip";
import { wLimiciePdf } from "@/lib/pdf/limit";
import { adresStrony } from "@/lib/email/serwer";
import { odpowiedziKarty, zbudujKarteDomu } from "@/lib/kartaDomu/serwer";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Karta domu PDF z odpowiedzi przewodnika (parametry jak /dobor/wynik). Bez danych osobowych w adresie. */
export async function GET(req: Request) {
  const sp = Object.fromEntries(new URL(req.url).searchParams);
  const o = odpowiedziKarty(sp);
  if (!o) return NextResponse.json({ blad: "Brakuje odpowiedzi przewodnika (metraż, rok budowy, ocieplenie)." }, { status: 400 });
  if (!wLimiciePdf(adresKlienta(req.headers), "karta-domu")) return NextResponse.json({ blad: "Za dużo pobrań. Spróbuj za godzinę." }, { status: 429 });
  const pdf = await zbudujKarteDomu(o, adresStrony());
  return new NextResponse(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="piecomat-karta-domu-${new Date().toISOString().slice(0, 10)}.pdf"`,
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
