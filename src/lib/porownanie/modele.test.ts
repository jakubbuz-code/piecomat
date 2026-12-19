import { describe, expect, it } from "vitest";
import { produkty, atrybutyKategorii } from "@/lib/demo/katalog";
import type { Produkt } from "@/lib/typy";
import { dostepneFiltry, filtruj, lepszeWartosci, podobneModele, ranking, slugiZParametru, sortuj, zbudujPorownanie, adresPorownania, tekstAtrybutu } from "./modele";

const pompy = produkty.filter((p) => p.kategoria === "pompa-ciepla-powietrze-woda");
const pellet = produkty.filter((p) => p.kategoria === "kociol-pellet");
const slug = (l: Produkt[]) => l.map((p) => p.slug);

describe("slugi porównania z adresu", () => {
  it("maks. 4, bez duplikatów i śmieci", () => {
    expect(slugiZParametru("a,b,a,ZŁY slug,c,d,e")).toEqual(["a", "b", "c", "d"]);
    expect(slugiZParametru(null)).toEqual([]);
    expect(adresPorownania(["a", "b"])).toBe("/porownaj/modele?m=a,b");
  });
});

describe("wyróżnienie lepszej wartości", () => {
  it("tylko przy jednoznacznym kierunku i co najmniej 2 różnych znanych wartościach", () => {
    expect(lepszeWartosci([3, 4, null], "wiecej_lepiej")).toEqual([false, true, false]);
    expect(lepszeWartosci([3, 4], "mniej_lepiej")).toEqual([true, false]);
    expect(lepszeWartosci([3, 4], undefined)).toEqual([false, false]);
    expect(lepszeWartosci([4, 4], "wiecej_lepiej")).toEqual([false, false]);
    expect(lepszeWartosci([4, null], "wiecej_lepiej")).toEqual([false, false]);
  });
});

describe("budowa porównania", () => {
  const grupy = zbudujPorownanie({ produkty: pompy, atrybuty: atrybutyKategorii["pompa-ciepla-powietrze-woda"], oferty: {} });
  const wiersz = (k: string) => grupy.flatMap((g) => g.wiersze).find((w) => w.klucz === k)!;
  it("grupy w ustalonej kolejności, puste pominięte, wymiary jawnie „do weryfikacji”", () => {
    expect(grupy.map((g) => g.klucz)).toEqual(["ceny", "moc", "efektywnosc", "halas", "wymiary", "dotacja", "montaz", "gwarancja"]);
    expect(wiersz("wymiary").komorki.every((k) => k.tekst === "do weryfikacji" && k.brak)).toBe(true);
  });
  it("SCOP: wyższy lepszy; głośność: niższa lepsza; moc i czynnik bez wyróżnienia", () => {
    const scop = wiersz("atr-scop55");
    expect(scop.komorki.filter((k) => k.lepsza)).toHaveLength(1);
    expect(scop.komorki[pompy.findIndex((p) => p.atrybuty.scop55 === 3.8)].lepsza).toBe(true);
    const gl = wiersz("atr-glosnosc");
    expect(gl.komorki[pompy.findIndex((p) => p.atrybuty.glosnosc === 46)].lepsza).toBe(true);
    expect(wiersz("moc").komorki.some((k) => k.lepsza)).toBe(false);
    expect(wiersz("atr-czynnik").komorki.some((k) => k.lepsza)).toBe(false);
  });
  it("„tylko różnice”: identyczne wiersze oznaczone jako bez różnic", () => {
    expect(wiersz("zum").rozne).toBe(false);
    expect(wiersz("moc").rozne).toBe(true);
  });
  it("brak ofert = „brak aktualnych ofert”, bez wyróżnienia", () => {
    expect(wiersz("cenaSklep").komorki.every((k) => k.brak && !k.lepsza)).toBe(true);
  });
  it("kotły: grupa komina tylko gdy są wymagania", () => {
    const g = zbudujPorownanie({ produkty: pellet.slice(0, 2), atrybuty: atrybutyKategorii["kociol-pellet"] });
    expect(g.some((x) => x.klucz === "komin")).toBe(true);
  });
  it("tekst atrybutu: liczby po polsku, brak = do weryfikacji", () => {
    expect(tekstAtrybutu(3.5)).toBe("3,5");
    expect(tekstAtrybutu(null)).toBe("do weryfikacji");
    expect(tekstAtrybutu(true)).toBe("tak");
  });
});

describe("filtry i sortowanie", () => {
  it("dostępne filtry tylko z danych", () => {
    const d = dostepneFiltry(pompy);
    expect(d.czynniki).toEqual(["R290", "R32"]);
    expect(d.efektywnosc?.etykieta).toMatch(/SCOP/);
    expect(d.glosnosc).toBe(true);
    const seed = dostepneFiltry(pellet.filter((p) => !p.demo));
    expect(seed.efektywnosc).toBeNull();
    expect(seed.czynniki).toEqual([]);
  });
  it("filtr po parametrze ukrywa modele bez danych i liczy je", () => {
    const { lista, bezDanych } = filtruj(pellet, { efektywnoscMin: 92 });
    expect(lista.every((p) => (p.atrybuty.sprawnosc as number) >= 92)).toBe(true);
    expect(bezDanych).toBe(pellet.filter((p) => p.atrybuty.sprawnosc == null).length);
    expect(filtruj(pompy, { czynnik: "R290" }).lista.map((p) => p.model)).toEqual(["Air 10 Monoblok"]);
    expect(filtruj(pompy, { glosnoscMax: 50 }).lista).toHaveLength(2);
  });
  it("sortowanie: braki na końcu, kierunek wg kryterium", () => {
    expect(sortuj(pompy, "glosnosc").map((p) => p.atrybuty.glosnosc)).toEqual([46, 50, 55]);
    expect(sortuj(pompy, "efektywnosc")[0].model).toBe("Air 12 Split Premium");
    const s = sortuj(pellet, "cena");
    expect(s[s.length - 1].cenaBrutto).toBeNull();
    expect(slug(sortuj(pompy, "dopasowanie", { moc: 9 }))[0]).toBe("demotherm-air-10-monoblok");
  });
  it("sortowanie po ofertach: więcej sklepów wyżej", () => {
    const of = { [pompy[0].slug]: { od: 1, liczba: 1, demo: false }, [pompy[1].slug]: { od: 1, liczba: 3, demo: false } };
    expect(sortuj(pompy, "oferty", { oferty: of }).map((p) => p.slug).slice(0, 2)).toEqual([pompy[1].slug, pompy[0].slug]);
  });
});

describe("rankingi i podobne modele", () => {
  it("ranking tylko z modeli ze znaną wartością", () => {
    const r = ranking(pellet, "efektywnosc", {}, 3);
    expect(r.map((x) => x.wartosc)).toEqual(["sprawność 94%", "sprawność 92%", "sprawność 91%"]);
    expect(ranking(pellet, "oferty", {}, 3)).toEqual([]);
  });
  it("podobne: ta sama kategoria, najbliższa moc", () => {
    const p = pompy.find((x) => x.mocKw === 10)!;
    expect(podobneModele(p, produkty, 2).every((x) => x.kategoria === p.kategoria && x.slug !== p.slug)).toBe(true);
  });
});
