import { describe, expect, it } from "vitest";
import { stawka } from "@/lib/wycena";

describe("kolejność cenników", () => {
  it("stawka instalatora dla powiatu ma pierwszeństwo", () => {
    expect(stawka("montaz_kociol", "małopolskie", "wielicki", "i1")).toMatchObject({ kwota: 2600, czyj: expect.stringContaining("instalatora") });
  });
  it("potem stawka instalatora dla województwa", () => {
    expect(stawka("montaz_pc", "małopolskie", "wielicki", "i1").kwota).toBe(5200);
  });
  it("potem ogólna stawka instalatora", () => {
    expect(stawka("rury_mb", "mazowieckie", "Warszawa", "i1").kwota).toBe(95);
  });
  it("potem cennik regionalny, powiat nadpisuje województwo", () => {
    expect(stawka("montaz_kociol", "małopolskie", "nowotarski", null)).toMatchObject({ kwota: 3000, czyj: expect.stringContaining("powiat") });
    expect(stawka("montaz_kociol", "małopolskie", "Kraków", null).kwota).toBe(2800);
  });
  it("brak cennika → wycena po kontakcie, nigdy liczba", () => {
    expect(stawka("montaz_kociol", "podlaskie", "białostocki", null)).toEqual({ kwota: null, czyj: "brak cennika – wycena po kontakcie" });
  });
});
