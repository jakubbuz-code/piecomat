import { describe, expect, it } from "vitest";
import { domyslnaRetencja, granica, polaPoAnonimizacji, sprawdzRetencje } from "./retencja";

describe("retencja", () => {
  it("domyślnie nic nie jest usuwane", () => {
    expect(granica(new Date(), domyslnaRetencja.zapytaniaMies, "mies")).toBeNull();
  });
  it("granice w miesiącach i dniach", () => {
    const t = new Date("2026-12-05T10:00:00Z");
    expect(granica(t, 24, "mies")?.toISOString()).toBe("2024-12-05T10:00:00.000Z");
    expect(granica(t, 30, "dni")?.toISOString()).toBe("2026-11-05T10:00:00.000Z");
  });
  it("walidacja", () => {
    expect(sprawdzRetencje(domyslnaRetencja)).toBeNull();
    expect(sprawdzRetencje({ ...domyslnaRetencja, zapytaniaMies: 0 })).not.toBeNull();
    expect(sprawdzRetencje({ ...domyslnaRetencja, kodySmsDni: 1.5 })).not.toBeNull();
  });
  it("anonimizacja usuwa dane osobowe i gclid, zostawia UTM", () => {
    const p = polaPoAnonimizacji({ utm_source: "google", gclid: "abc" }, new Date("2026-12-05T00:00:00Z"));
    expect(p).toMatchObject({ telefon: "", email: null, ip: null, kodPocztowy: "", zrodlo: { utm_source: "google" } });
    expect("gclid" in p.zrodlo).toBe(false);
  });
});
