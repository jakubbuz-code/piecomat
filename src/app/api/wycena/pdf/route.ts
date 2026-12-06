import { NextResponse } from "next/server";
import { wycenaZParametrow } from "@/lib/wycenaZParametrow";
import { pdfWyceny } from "@/lib/pdf/wycena";
import { reklamaDoPdf } from "@/lib/reklamy/kanaly";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** PDF z wyceną orientacyjną dla parametrów z wyniku doboru (te same parametry co /dobor/wynik). */
export async function GET(req: Request) {
  const sp = Object.fromEntries(new URL(req.url).searchParams);
  const d = await wycenaZParametrow(sp);
  // Sekcja reklamowa na osobnej, ostatniej stronie – wybierana po wyliczeniu wyceny, bez wpływu na nią.
  const pdf = await pdfWyceny(d, new Date(), await reklamaDoPdf({ kategoria: d.wybrana, wojewodztwo: d.lok?.wojewodztwo }));
  return new NextResponse(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="piecomat-wycena-${new Date().toISOString().slice(0, 10)}.pdf"`,
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
