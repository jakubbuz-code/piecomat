import "server-only";
import { pobierzKatalog } from "@/lib/katalog/serwer";
import { podsumowaniaOfert } from "@/lib/gdzieKupic/serwer";
import type { ProduktPrzewodnika } from "./przewodnikLogika";

const liczbaAtr = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** Katalog w formie przewodnika: dane z kart producentów + najniższa oferta sklepu (oznaczenie „demo” z obu źródeł). */
export async function produktyPrzewodnika() {
  const katalog = await pobierzKatalog();
  const oferty = await podsumowaniaOfert(katalog.produkty.map((p) => p.slug));
  const produkty: ProduktPrzewodnika[] = katalog.produkty.map((p) => ({
    slug: p.slug,
    nazwa: `${p.producent} ${p.model}`,
    kategoria: p.kategoria,
    kategoriaNazwa: katalog.kategoria(p.kategoria)?.nazwa ?? p.kategoria,
    mocKw: p.mocKw,
    zakresMocy: p.zakresMocy,
    cenaOd: oferty[p.slug]?.od ?? null,
    listaZum: p.listaZum,
    sprawnosc: liczbaAtr(p.atrybuty.scop55) ?? liczbaAtr(p.atrybuty.sprawnosc),
    demo: p.demo || Boolean(oferty[p.slug]?.demo),
  }));
  return { katalog, oferty, produkty };
}
