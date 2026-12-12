import { describe, expect, it } from "vitest";
import { FAQ, GRUPY_FAQ, blokiOdpowiedzi, faqJsonLd, tekstOdpowiedzi } from "./faq";
import type { Inline } from "./mdx";
import { ZRODLA } from "./zrodla";

const tekst = (t: Inline[]) => t.map((e) => e.t).join("");

describe("FAQ", () => {
  it("ma co najmniej 30 pytań, unikalne kotwice i co najmniej 3 pytania w każdej grupie", () => {
    expect(FAQ.length).toBeGreaterThanOrEqual(30);
    expect(new Set(FAQ.map((p) => p.id)).size).toBe(FAQ.length);
    for (const g of GRUPY_FAQ) expect(FAQ.filter((p) => p.grupa === g.id).length, g.nazwa).toBeGreaterThanOrEqual(3);
    for (const p of FAQ) expect(p.id).toMatch(/^[a-z0-9-]+$/);
  });

  it("odpowiedzi parsują się w bezpiecznym podzbiorze Markdown", () => {
    for (const p of FAQ) expect(() => blokiOdpowiedzi(p), p.id).not.toThrow();
  });

  it("zasada „Nie zgadujemy”: liczba tylko w akapicie lub punkcie (albo liście po akapicie) z linkiem https i z listą źródeł", () => {
    for (const p of FAQ) {
      const bloki = blokiOdpowiedzi(p);
      const elementy = bloki.flatMap((b) => (b.typ === "akapit" ? [b.tresc] : b.typ === "lista" ? b.elementy : []));
      const maLink = (t: Inline[]) => t.some((e) => e.typ === "link" && e.href.startsWith("https://"));
      // Punkt listy może dziedziczyć źródło z akapitu bezpośrednio przed listą („Według strony [X]: …”).
      const zLiczba: Inline[][] = [];
      bloki.forEach((b, i) => {
        const poprzedni = bloki[i - 1];
        const wstep = poprzedni?.typ === "akapit" && maLink(poprzedni.tresc);
        if (b.typ === "akapit" && /\d/.test(tekst(b.tresc))) zLiczba.push(b.tresc);
        if (b.typ === "lista") for (const e of b.elementy) if (/\d/.test(tekst(e)) && !wstep) zLiczba.push(e);
      });
      for (const t of zLiczba) {
        expect(maLink(t), `${p.id}: „${tekst(t).slice(0, 70)}”`).toBe(true);
      }
      if (zLiczba.length) expect(p.zrodla.length, p.id).toBeGreaterThan(0);
      // Każdy link https w odpowiedzi jest na liście źródeł pytania (z datą sprawdzenia).
      const linki = elementy.flat().flatMap((e) => (e.typ === "link" && e.href.startsWith("https://") ? [e.href] : []));
      for (const l of linki) expect(p.zrodla.map((z) => z.url), `${p.id}: ${l}`).toContain(l);
    }
  });

  it("źródła to oficjalne strony z datą sprawdzenia", () => {
    for (const z of Object.values(ZRODLA)) {
      expect(z.url).toMatch(/^https:\/\/(czystepowietrze\.gov\.pl|www\.gov\.pl|lista-zum\.ios\.edu\.pl)/);
      expect(z.sprawdzono).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it("JSON-LD FAQPage zawiera wszystkie pytania z odpowiedzią tekstową", () => {
    const j = faqJsonLd();
    expect(j["@type"]).toBe("FAQPage");
    expect(j.mainEntity).toHaveLength(FAQ.length);
    expect(j.mainEntity[0].acceptedAnswer.text).toBe(tekstOdpowiedzi(FAQ[0]));
    expect(JSON.stringify(j)).not.toMatch(/\]\(/); // bez składni Markdown
  });
});
