import { NextResponse } from "next/server";
import { wycenaZParametrow } from "@/lib/wycenaZParametrow";
import { pdfWyceny } from "@/lib/pdf/wycena";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** PDF z wyceną orientacyjną dla parametrów z wyniku doboru (te same parametry co /dobor/wynik). */
export async function GET(req: Request) {
  const sp = Object.fromEntries(new URL(req.url).searchParams);
  const pdf = await pdfWyceny(await wycenaZParametrow(sp));
  return new NextResponse(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="piecomat-wycena-${new Date().toISOString().slice(0, 10)}.pdf"`,
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
