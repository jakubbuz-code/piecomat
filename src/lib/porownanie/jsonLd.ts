/**
 * Dane strukturalne karty modelu: Product + AggregateOffer.
 * Tylko prawdziwe dane: produkt pokazowy (demo) – brak JSON-LD; oferty demo nigdy nie trafiają do AggregateOffer;
 * bez aktualnych prawdziwych ofert – Product bez „offers”. Bez ocen (aggregateRating) – nie mamy prawdziwych opinii.
 */
import type { Produkt } from "@/lib/typy";
import type { OfertaPubliczna } from "@/lib/gdzieKupic/oferty";
import { adresSerwisu } from "@/lib/seo";

export function produktJsonLd(p: Produkt, oferty: OfertaPubliczna[], nazwaKategorii?: string): Record<string, unknown> | null {
  if (p.demo) return null;
  const prawdziwe = oferty.filter((o) => !o.demo);
  const dane: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: `${p.producent} ${p.model}`,
    brand: { "@type": "Brand", name: p.producent },
    url: `${adresSerwisu}/produkty/${p.slug}`,
    ...(nazwaKategorii ? { category: nazwaKategorii } : {}),
    ...(p.opis ? { description: p.opis } : {}),
    ...(p.zdjecie ? { image: p.zdjecie.url } : {}),
  };
  if (prawdziwe.length) {
    const ceny = prawdziwe.map((o) => o.cenaBrutto);
    dane.offers = {
      "@type": "AggregateOffer",
      priceCurrency: "PLN",
      lowPrice: Math.min(...ceny).toFixed(2),
      highPrice: Math.max(...ceny).toFixed(2),
      offerCount: prawdziwe.length,
    };
  }
  return dane;
}
