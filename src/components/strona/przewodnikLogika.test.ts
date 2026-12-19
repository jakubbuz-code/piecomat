import { describe, expect, it } from "vitest";
import { wspolczynnikiPokazowe } from "@/lib/silnik/wspolczynniki";
import { formatujKod, odmianaModeli, odpowiedziZParametrow, parametryZOdpowiedzi, propozycje, wynikPrzewodnika, zakresMocy, type ProduktPrzewodnika } from "./przewodnikLogika";

const wsp = wspolczynnikiPokazowe();
const produkt = (x: Partial<ProduktPrzewodnika>): ProduktPrzewodnika => ({ slug: "p", nazwa: "P", kategoria: "kociol-pellet", kategoriaNazwa: "Pellet", mocKw: 15, zakresMocy: null, cenaOd: 1000, listaZum: "nie", sprawnosc: null, demo: true, ...x });

describe("przewodnik – parametry adresu", () => {
  it("odpowiedzi → adres → odpowiedzi (link powrotny z karty domu)", () => {
    const o = { metraz: 140, rok: "1996-2008" as const, ocieplenie: "czesciowe" as const, teraz: "wegiel" as const, priorytet: "rachunki" as const, kod: "32-020", osoby: 4 };
    const q = parametryZOdpowiedzi(o);
    expect(q.get("paliwo")).toBe("wegiel");
    expect(q.get("kod")).toBe("32-020");
    expect(odpowiedziZParametrow(Object.fromEntries(q))).toEqual(o);
  });
  it("nowy dom: teraz=brak bez paliwa; pominięty kod = pusty", () => {
    const q = parametryZOdpowiedzi({ metraz: 100, rok: "od2017", ocieplenie: "pelne", teraz: "brak", kod: "" });
    expect(q.get("paliwo")).toBeNull();
    expect(q.get("teraz")).toBe("brak");
    expect(q.get("kod")).toBeNull();
    expect(odpowiedziZParametrow(Object.fromEntries(q))?.teraz).toBe("brak");
  });
  it("niepełne albo błędne parametry = null (przewodnik od początku)", () => {
    expect(odpowiedziZParametrow({ metraz: "140" })).toBeNull();
    expect(odpowiedziZParametrow({ metraz: "abc", rok: "od2017", ocieplenie: "pelne" })).toBeNull();
    expect(odpowiedziZParametrow({ metraz: "140", rok: "1700", ocieplenie: "pelne" })).toBeNull();
  });
  it("kod pocztowy: same cyfry → 00-000", () => {
    expect(formatujKod("32020")).toBe("32-020");
    expect(formatujKod("32-0")).toBe("32-0");
    expect(formatujKod("ab12")).toBe("12");
  });
});

describe("przewodnik – zakres mocy zamiast fałszywej precyzji", () => {
  it("zakres z przedziału W/m² dla roku, zaokrąglony na zewnątrz; środek po pytaniu o ocieplenie", () => {
    const o = { metraz: 140, rok: "1996-2008" as const };
    const bez = zakresMocy(wsp, o, null);
    // Wskaźniki 80–100 W/m² (spec) × 140 m² = 11,2–14 kW.
    expect(bez).toEqual({ od: 11, do: 14, srodek: null });
    const pelne = { ...o, ocieplenie: "czesciowe" as const };
    const z = zakresMocy(wsp, pelne, wynikPrzewodnika(wsp, pelne));
    expect(z?.srodek).toBeGreaterThanOrEqual(z!.od);
    expect(z?.srodek).toBeLessThanOrEqual(z!.do);
  });
  it("bez roku i bez wartości domyślnej = null (do weryfikacji)", () => {
    const w = { ...wsp, domyslne: { ...wsp.domyslne, rok: null } };
    expect(zakresMocy(w, { metraz: 120, rok: "nie_wiem" }, null)).toBeNull();
  });
});

describe("przewodnik – propozycje i odmiana", () => {
  it("po jednym modelu z kategorii, tylko pasujące mocą", () => {
    const lista = [produkt({ slug: "a", kategoria: "pompa-ciepla-powietrze-woda" }), produkt({ slug: "b" }), produkt({ slug: "c", cenaOd: 500 }), produkt({ slug: "d", mocKw: 5 })];
    const w = propozycje(lista, 12, "zakup").map((p) => p.slug);
    expect(w).not.toContain("d");
    expect(w[0]).toBe("c");
    expect(new Set(propozycje(lista, 12, "rachunki").slice(0, 2).map((p) => p.kategoria)).size).toBe(2);
  });
  it("odmiana „model”", () => {
    expect([1, 2, 5, 12, 22].map(odmianaModeli)).toEqual(["model", "modele", "modeli", "modeli", "modele"]);
  });
});
