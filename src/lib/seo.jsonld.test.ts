import { describe, expect, it } from "vitest";
import { artykulJsonLd, autorRedakcjaJsonLd, organizacjaJsonLd, serwisJsonLd } from "@/lib/seo";
import { produktJsonLd } from "@/lib/porownanie/jsonLd";
import { adresObrazkaDoboru, zakresDoObrazka } from "@/lib/og/dobor";
import type { Produkt } from "@/lib/typy";

describe("JSON-LD", () => {
  it("Organization: nazwa, adres i logo – bez danych kontaktowych", () => {
    const o = organizacjaJsonLd();
    expect(o["@type"]).toBe("Organization");
    expect(o.url).toBe("https://piecomat.pl");
    expect(o).not.toHaveProperty("telephone");
    expect(o).not.toHaveProperty("address");
  });

  it("WebSite bez SearchAction (brak wyszukiwarki pełnotekstowej)", () => {
    const w = serwisJsonLd();
    expect(w["@type"]).toBe("WebSite");
    expect(w.url).toBe("https://piecomat.pl");
    expect(w.inLanguage).toBe("pl-PL");
    expect(w).not.toHaveProperty("potentialAction");
  });

  it("Article: autor to Redakcja z adresem /redakcja, data aktualizacji tylko w formacie RRRR-MM-DD", () => {
    const a = artykulJsonLd({ tytul: "T", opis: "O", sciezka: "/poradniki/x", aktualizacja: "2026-12-12" });
    expect(a.author).toEqual(autorRedakcjaJsonLd());
    expect(a.author.url).toBe("https://piecomat.pl/redakcja");
    expect(a.mainEntityOfPage).toBe("https://piecomat.pl/poradniki/x");
    expect(a.dateModified).toBe("2026-12-12");
    expect(a).not.toHaveProperty("datePublished");
    const b = artykulJsonLd({ tytul: "T", opis: "O", sciezka: "/poradniki/x", aktualizacja: "do weryfikacji" });
    expect(b).not.toHaveProperty("dateModified");
  });

  it("Product: model demo nie emituje danych strukturalnych", () => {
    const p = { slug: "x", producent: "P", model: "M", demo: true } as unknown as Produkt;
    expect(produktJsonLd(p, [])).toBeNull();
  });

  it("Product: bez prawdziwych ofert – brak offers (oferty demo pomijane)", () => {
    const p = { slug: "x", producent: "P", model: "M", demo: false, opis: null, zdjecie: null } as unknown as Produkt;
    const ld = produktJsonLd(p, [{ demo: true, cenaBrutto: 100 } as never]);
    expect(ld).not.toBeNull();
    expect(ld).not.toHaveProperty("offers");
    expect(ld).not.toHaveProperty("aggregateRating");
  });
});

describe("obrazek podglądu wyniku doboru", () => {
  it("przyjmuje tylko rozsądny zakres liczb całkowitych", () => {
    expect(zakresDoObrazka("8", "11")).toEqual([8, 11]);
    expect(zakresDoObrazka("11", "8")).toBeNull();
    expect(zakresDoObrazka("0", "5")).toBeNull();
    expect(zakresDoObrazka("8.5", "11")).toBeNull();
    expect(zakresDoObrazka("<script>", "11")).toBeNull();
    expect(zakresDoObrazka(null, "11")).toBeNull();
    expect(zakresDoObrazka("8", "999")).toBeNull();
  });

  it("buduje adres obrazka", () => {
    expect(adresObrazkaDoboru([8, 11])).toBe("/og/dobor?od=8&do=11");
    expect(adresObrazkaDoboru(null)).toBe("/og/dobor");
  });
});
