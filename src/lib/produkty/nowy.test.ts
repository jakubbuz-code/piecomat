import { describe, expect, it } from "vitest";
import { schematNowegoProduktu, slugProduktu } from "./nowy";

const baza = { producent: "Kotłospaw", model: "SlimKo Plus 16", kategoria: "kociol-pellet", osprzet: false, rodzaj: "", klasa: "" as const, pojemnoscL: "", jednostka: "" };

describe("nowy produkt z panelu", () => {
  it("slug bez polskich znaków", () => expect(slugProduktu("Kotłospaw", "SlimKo Plus 16")).toBe("kotlospaw-slimko-plus-16"));
  it("urządzenie: tylko nazwa, bez parametrów", () => {
    expect(schematNowegoProduktu.parse(baza)).toEqual({ producent: "Kotłospaw", model: "SlimKo Plus 16", kategoria: "kociol-pellet", osprzet: false, klasa: null, atrybuty: null });
  });
  it("osprzęt wymaga rodzaju i klasy; pojemność opcjonalna", () => {
    expect(schematNowegoProduktu.safeParse({ ...baza, osprzet: true }).success).toBe(false);
    expect(schematNowegoProduktu.parse({ ...baza, osprzet: true, rodzaj: "bufor", klasa: "SREDNIA", pojemnoscL: "500" }).atrybuty).toEqual({ rodzaj: "bufor", pojemnoscL: 500, jednostka: "szt." });
  });
});
