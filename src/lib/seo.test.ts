import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { breadcrumbJsonLd, czyNoindex, sciezkiPrywatne } from "@/lib/seo";
import { poradniki } from "@/lib/tresci/poradniki";
import sitemap from "@/app/sitemap";
import robots from "@/app/robots";

describe("seo", () => {
  it("noindex włącza się przez NOINDEX albo DEMO_MODE", () => {
    expect(czyNoindex({ NOINDEX: "true" })).toBe(true);
    expect(czyNoindex({ DEMO_MODE: "true" })).toBe(true);
    expect(czyNoindex({ NOINDEX: "false" })).toBe(false);
    expect(czyNoindex({})).toBe(false);
  });

  it("opisy poradników mają 120–160 znaków", () => {
    for (const p of poradniki) {
      expect(p.metaOpis.length).toBeGreaterThanOrEqual(120);
      expect(p.metaOpis.length).toBeLessThanOrEqual(160);
    }
  });

  it("breadcrumb numeruje pozycje od 1 i pomija adres ostatniego elementu", () => {
    const dane = breadcrumbJsonLd([{ nazwa: "Start", url: "/" }, { nazwa: "Koniec" }]);
    expect(dane.itemListElement.map((i) => i.position)).toEqual([1, 2]);
    expect(dane.itemListElement[1]).not.toHaveProperty("item");
  });

  it("sitemap nie zawiera ścieżek prywatnych ani wyników z parametrami", async () => {
    const adresy = (await sitemap()).map((w) => w.url);
    expect(adresy.length).toBeGreaterThan(0);
    for (const url of adresy) {
      for (const prywatna of sciezkiPrywatne) expect(url).not.toContain(`piecomat.pl${prywatna}`);
      expect(url).not.toContain("?");
    }
  });

  it("robots blokuje wszystko i nie podaje sitemap przy noindex", async () => {
    const stare = process.env.NOINDEX;
    process.env.NOINDEX = "true";
    try {
      expect(robots()).toEqual({ rules: { userAgent: "*", disallow: "/" } });
      expect(await sitemap()).toEqual([]);
    } finally {
      if (stare === undefined) delete process.env.NOINDEX;
      else process.env.NOINDEX = stare;
    }
  });
});
