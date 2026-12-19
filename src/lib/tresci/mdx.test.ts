import { describe, expect, it } from "vitest";
import { bezpiecznyHref, parsujInline, parsujMdx, type Inline } from "./mdx";
import { poradnikZPliku, wczytajPoradniki } from "./poradniki";

describe("podzbiór MDX poradników", () => {
  it("frontmatter, nagłówki, akapity, listy i wejście do doboru", () => {
    const d = parsujMdx(`---\ntytul: Test: dwukropek\nopis: "w cudzysłowie"\n---\n\n{/* komentarz */}\n## Nagłówek\n\nPierwsza linia\ndruga linia z **pogrubieniem**.\n\n- punkt [link](/dobor)\n- drugi\n\n<WejscieDoDoboru tekst="Dobierz" href="/dobor" />\n<Uwaga>Uwaga testowa</Uwaga>\n`);
    expect(d.meta).toEqual({ tytul: "Test: dwukropek", opis: "w cudzysłowie" });
    expect(d.bloki).toEqual([
      { typ: "naglowek", poziom: 2, tekst: "Nagłówek" },
      { typ: "akapit", tresc: [{ typ: "tekst", t: "Pierwsza linia druga linia z " }, { typ: "pogrubienie", t: "pogrubieniem" }, { typ: "tekst", t: "." }] },
      { typ: "lista", elementy: [[{ typ: "tekst", t: "punkt " }, { typ: "link", t: "link", href: "/dobor" }], [{ typ: "tekst", t: "drugi" }]] },
      { typ: "wejscie", tekst: "Dobierz", href: "/dobor" },
      { typ: "uwaga", tekst: "Uwaga testowa" },
    ]);
  });

  it("odrzuca HTML, nieznane komponenty i niebezpieczne linki", () => {
    expect(() => parsujMdx("<script>alert(1)</script>")).toThrow(/Niedozwolony znacznik/);
    expect(() => parsujMdx("<Reklama />")).toThrow();
    expect(() => parsujInline("[x](javascript:alert(1))")).toThrow(/Niedozwolony link/);
    expect(() => parsujMdx('<WejscieDoDoboru tekst="x" href="https://obcy.pl" />')).toThrow();
    expect(() => parsujMdx("# H1")).toThrow();
    expect(bezpiecznyHref("//obcy.pl")).toBe(false);
    // Przeglądarki traktują „/\\” jak „//” – adres protokołowo-względny do obcej domeny.
    expect(bezpiecznyHref("/\\obcy.pl")).toBe(false);
    expect(bezpiecznyHref("/a\\b")).toBe(false);
    expect(bezpiecznyHref("/dobor?kat=pompa")).toBe(true);
    expect(() => parsujMdx('<WejscieDoDoboru tekst="x" href="/\\obcy.pl" />')).toThrow(/ścieżka wewnętrzna/);
    expect(bezpiecznyHref("https://www.gov.pl/x")).toBe(true);
  });

  it("poradnik wymaga pól nagłówka", () => {
    expect(() => poradnikZPliku("x", "---\ntytul: A\n---\n")).toThrow(/brak pola/);
  });

  it("wszystkie pliki z content/poradniki są poprawne i mają wejście do doboru", () => {
    const lista = wczytajPoradniki();
    expect(lista.length).toBeGreaterThanOrEqual(8);
    expect(lista.filter((p) => p.pdf)).toHaveLength(1);
    for (const p of lista) {
      expect(p.bloki.some((b) => b.typ === "wejscie") || p.cta.href.startsWith("/dobor")).toBe(true);
    }
  });

  it("zasada „Nie zgadujemy”: liczba w poradniku tylko w akapicie lub punkcie z linkiem https do źródła", () => {
    for (const p of wczytajPoradniki()) {
      const tekst = (t: Inline[]) => t.map((e) => e.t).join("");
      const maZrodlo = (t: Inline[]) => t.some((e) => e.typ === "link" && e.href.startsWith("https://"));
      const zLiczbami: Inline[][] = [];
      for (const b of p.bloki) {
        if (b.typ === "naglowek" || b.typ === "uwaga" || b.typ === "wejscie") expect(("tekst" in b ? b.tekst : ""), p.slug).not.toMatch(/\d/);
        if (b.typ === "akapit") zLiczbami.push(b.tresc);
        if (b.typ === "lista") zLiczbami.push(...b.elementy);
      }
      for (const t of zLiczbami.filter((t) => /\d/.test(tekst(t)))) {
        expect(maZrodlo(t), `${p.slug}: „${tekst(t).slice(0, 80)}” – liczba bez źródła`).toBe(true);
      }
      // Poradnik z liczbami ma sekcję „Źródła” i datę sprawdzenia w polu aktualizacja.
      if (zLiczbami.some((t) => /\d/.test(tekst(t)))) {
        expect(p.bloki.some((b) => b.typ === "naglowek" && b.tekst === "Źródła"), p.slug).toBe(true);
        expect(p.aktualizacja, p.slug).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      }
    }
  });
});
