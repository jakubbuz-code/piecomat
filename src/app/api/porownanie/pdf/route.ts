import { NextResponse } from "next/server";
import { porownanieZParametrow } from "@/lib/porownanie/serwer";
import { pdfPorownania } from "@/lib/pdf/porownanie";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** PDF porównania źródeł ciepła dla parametrów strony /porownaj/zrodla-ciepla. */
export async function GET(req: Request) {
  const sp = Object.fromEntries(new URL(req.url).searchParams);
  const pdf = await pdfPorownania(await porownanieZParametrow(sp));
  return new NextResponse(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="piecomat-porownanie-${new Date().toISOString().slice(0, 10)}.pdf"`,
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
