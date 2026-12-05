import { NextResponse } from "next/server";
import { cronAutoryzowany } from "@/lib/system/cron";
import { nazwaSrodowiska, wyslijAlert } from "@/lib/system/serwer";

export const dynamic = "force-dynamic";

/**
 * Alert z zewnętrznego monitora (deploy/monitor.sh) przez adapter e-mail aplikacji i webhook.
 * Gdy aplikacja nie odpowiada, monitor wysyła webhook sam. Treść: krótki tekst bez danych osobowych.
 */
export async function POST(req: Request) {
  if (!cronAutoryzowany(req.headers.get("authorization"))) return NextResponse.json({ blad: "brak autoryzacji" }, { status: 401 });
  const dane = (await req.json().catch(() => null)) as { tekst?: unknown } | null;
  const tekst = typeof dane?.tekst === "string" ? dane.tekst.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ").slice(0, 1000).trim() : "";
  if (!tekst) return NextResponse.json({ blad: "brak treści" }, { status: 400 });
  const w = await wyslijAlert(`[Piecomat ${nazwaSrodowiska()}] Monitor dostępności`, tekst);
  const ok = w.email || w.webhook === true;
  return NextResponse.json({ ok, ...w }, { status: ok ? 200 : 502 });
}
