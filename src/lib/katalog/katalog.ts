import type { DefinicjaAtrybutu, Kategoria, Osprzet, Produkt } from "@/lib/typy";

/** Katalog strony publicznej (z bazy albo pokazowy) z tymi samymi wyszukiwaniami co dawny moduł demo. */
export interface Katalog {
  kategorie: Kategoria[];
  produkty: Produkt[];
  osprzet: Osprzet[];
  atrybutyKategorii: Record<string, DefinicjaAtrybutu[]>;
  /** true = dane pokazowe z kodu (brak bazy). */
  zKodu: boolean;
  kategoria(slug: string): Kategoria | undefined;
  produkt(slug: string): Produkt | undefined;
  produktyKategorii(kat: string): Produkt[];
}

export function zbudujKatalog(d: Pick<Katalog, "kategorie" | "produkty" | "osprzet" | "atrybutyKategorii" | "zKodu">): Katalog {
  return {
    ...d,
    kategoria: (slug) => d.kategorie.find((k) => k.slug === slug),
    produkt: (slug) => d.produkty.find((p) => p.slug === slug),
    produktyKategorii: (kat) => d.produkty.filter((p) => p.kategoria === kat),
  };
}
