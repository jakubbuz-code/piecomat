import { describe, expect, it } from "vitest";
import { dzienUTC, historiaPokazowa, podsumujHistorie, punktDnia } from "./historia";
import type { OfertaPubliczna } from "./oferty";
import { produktJsonLd } from "@/lib/porownanie/jsonLd";
import { produkty } from "@/lib/demo/katalog";

const teraz = new Date("2026-12-12T10:00:00Z");
const o = (x: Partial<OfertaPubliczna>): OfertaPubliczna => ({ id: "x", sklep: "S", cenaBrutto: 1000, kosztDostawy: null, dostawaOpis: null, dostepnosc: "DOSTEPNY", aktualizacja: teraz, waznoscGodzin: 72, demo: false, ...x });

describe("historia ceny", () => {
  it("punkt dnia = najniższa aktualna cena; brak ofert = brak zapisu", () => {
    expect(punktDnia([o({ sklep: "A", cenaBrutto: 900 }), o({ sklep: "B", cenaBrutto: 800, dostepnosc: "NIEDOSTEPNY" })], teraz)).toEqual({ dzien: dzienUTC(teraz), najnizsza: 900, liczbaSklepow: 1, demo: false });
    expect(punktDnia([], teraz)).toBeNull();
  });
  it("podsumowanie w oknie: min, maks, zmiana", () => {
    const h = podsumujHistorie(historiaPokazowa(10000, teraz), 90, teraz)!;
    expect(h.punkty).toHaveLength(30);
    expect(h.min).toBe(9900);
    expect(h.max).toBe(10400);
    expect(h.demo).toBe(true);
    expect(podsumujHistorie([], 90, teraz)).toBeNull();
  });
});

describe("JSON-LD karty modelu", () => {
  const demo = produkty.find((p) => p.demo)!;
  const prawdziwy = { ...demo, demo: false };
  it("produkt demo – brak JSON-LD", () => {
    expect(produktJsonLd(demo, [o({})])).toBeNull();
  });
  it("AggregateOffer tylko z prawdziwych ofert", () => {
    const ld = produktJsonLd(prawdziwy, [o({ cenaBrutto: 1000 }), o({ cenaBrutto: 1200 }), o({ cenaBrutto: 10, demo: true })]) as { offers: Record<string, unknown> };
    expect(ld.offers).toEqual({ "@type": "AggregateOffer", priceCurrency: "PLN", lowPrice: "1000.00", highPrice: "1200.00", offerCount: 2 });
    expect(produktJsonLd(prawdziwy, [o({ demo: true })])).not.toHaveProperty("offers");
  });
});
