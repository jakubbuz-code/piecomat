import { NextResponse } from "next/server";
import { porownanieZParametrow } from "@/lib/porownanie/serwer";
import { pdfPorownania } from "@/lib/pdf/porownanie";
import { reklamaDoPdf } from "@/lib/reklamy/kanaly";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** PDF porównania źródeł ciepła dla parametrów strony /porownaj/zrodla-ciepla. */
export async function GET(req: Request) {
  const sp = Object.fromEntries(new URL(req.url).searchParams);
  const d = await porownanieZParametrow(sp);
  // Reklama na osobnej, ostatniej stronie; załącznik do zapytania (instalator) jest bez reklam.
  const pdf = await pdfPorownania(d, new Date(), await reklamaDoPdf({ wojewodztwo: d.lok?.wojewodztwo }));
  return new NextResponse(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="piecomat-porownanie-${new Date().toISOString().slice(0, 10)}.pdf"`,
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
