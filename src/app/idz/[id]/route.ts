import { NextResponse } from "next/server";
import { przejdzDoOferty } from "@/lib/gdzieKupic/serwer";
import { miejsceZParametru } from "@/lib/gdzieKupic/oferty";
import { robot, wLimicieKlikniec } from "@/lib/gdzieKupic/limit";
import { adresKlienta } from "@/lib/ip";

export const dynamic = "force-dynamic";

const NAGLOWKI = { "cache-control": "no-store", "x-robots-tag": "noindex, nofollow" };

/**
 * Przejście do sklepu partnera („Gdzie kupić”). Przekierowanie wyłącznie na adres oferty zapisany w bazie, z linkiem
 * partnerskim ze źródła (bez otwartego przekierowania). Kliknięcie zapisywane bez danych osobowych (bez IP i ciasteczek),
 * z pominięciem robotów i nadmiarowych kliknięć. Oferta nieaktualna → karta produktu.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = new URL(req.url);
  if (!/^[a-z0-9-]{8,120}$/.test(id)) return NextResponse.redirect(new URL("/porownaj", u), { status: 303, headers: NAGLOWKI });
  const liczyc = !robot(req.headers.get("user-agent")) && req.headers.get("sec-fetch-site") !== "cross-site" && wLimicieKlikniec(adresKlienta(req.headers), id);
  const cel = await przejdzDoOferty(id, miejsceZParametru(u.searchParams.get("z")), liczyc).catch(() => ({ rodzaj: "brak" as const, slug: null }));
  if (cel.rodzaj === "sklep") return NextResponse.redirect(cel.url, { status: 302, headers: { ...NAGLOWKI, "referrer-policy": "origin" } });
  if (cel.rodzaj === "demo") {
    const d = new URL("/gdzie-kupic/pokazowa", u);
    d.searchParams.set("sklep", cel.sklep);
    d.searchParams.set("produkt", cel.slug);
    return NextResponse.redirect(d, { status: 303, headers: NAGLOWKI });
  }
  const powrot = new URL(cel.slug ? `/produkty/${cel.slug}` : "/porownaj", u);
  if (cel.slug) powrot.searchParams.set("oferta", "nieaktualna");
  return NextResponse.redirect(powrot, { status: 303, headers: NAGLOWKI });
}
