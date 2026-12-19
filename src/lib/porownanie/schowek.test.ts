import { describe, expect, it } from "vitest";
import { PUSTY_SCHOWEK, dodaj, odczytaj, usun, zAdresu } from "./schowek";

const p = (slug: string, kategoria = "k1") => ({ slug, nazwa: slug.toUpperCase(), kategoria });

describe("schowek porównania", () => {
  it("dodaje do 4 modeli jednej kategorii", () => {
    let s = PUSTY_SCHOWEK;
    for (const x of ["a", "b", "c", "d"]) s = dodaj(s, p(x)).stan;
    expect(s.pozycje).toHaveLength(4);
    expect(dodaj(s, p("e")).wynik).toBe("pelny");
    expect(dodaj(s, p("a")).wynik).toBe("juz_jest");
  });
  it("model z innej kategorii zaczyna nowe porównanie", () => {
    const s = dodaj(PUSTY_SCHOWEK, p("a")).stan;
    const w = dodaj(s, p("x", "k2"));
    expect(w.wynik).toBe("nowa_kategoria");
    expect(w.stan).toEqual({ kategoria: "k2", pozycje: [p("x", "k2")] });
  });
  it("usunięcie ostatniego czyści kategorię", () => {
    expect(usun(dodaj(PUSTY_SCHOWEK, p("a")).stan, "a")).toEqual(PUSTY_SCHOWEK);
  });
  it("odczyt odporny na uszkodzone dane", () => {
    expect(odczytaj("{zly json")).toEqual(PUSTY_SCHOWEK);
    expect(odczytaj(JSON.stringify({ pozycje: [p("a"), { slug: "<x>", nazwa: "x", kategoria: "k1" }, p("b", "k2")] })).pozycje.map((x) => x.slug)).toEqual(["a"]);
    expect(zAdresu([p("a"), p("b"), p("c"), p("d"), p("e")]).pozycje).toHaveLength(4);
  });
});
