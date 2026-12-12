import "server-only";
import { pobierzKatalog } from "@/lib/katalog/serwer";
import type { ProduktKatalogu } from "./lista";

/** Produkty z katalogu strony (z bazy albo pokazowe) w postaci potrzebnej liście kontrolnej. */
export async function produktyDoSprawdzenia(): Promise<ProduktKatalogu[]> {
  const k = await pobierzKatalog();
  return k.produkty.map((p) => ({
    slug: p.slug, producent: p.producent, model: p.model, kategoria: p.kategoria, mocKw: p.mocKw, zakresMocy: p.zakresMocy,
    listaZum: p.listaZum, cenaBrutto: p.cenaBrutto, zrodloCeny: p.zrodloCeny, demo: p.demo,
  }));
}
