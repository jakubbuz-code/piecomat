import { describe, expect, it } from "vitest";
import { schematDokumentu, schematGrafiki, schematLicencji, schematProducenta } from "./dokumenty";

describe("dokumenty i licencje", () => {
  it("dokument wymaga https i rodzaju", () => {
    expect(schematDokumentu.safeParse({ rodzaj: "dtr", nazwa: "DTR", url: "http://x.pl/a.pdf", data: "" }).success).toBe(false);
    expect(schematDokumentu.parse({ rodzaj: "dtr", nazwa: "DTR", url: "https://x.pl/a.pdf", data: "2026-11-30" }).data).toEqual(new Date("2026-11-30T00:00:00Z"));
  });
  it("grafika: puste pola = null", () => expect(schematGrafiki.parse({ url: "https://x.pl/z.jpg", wlasciciel: "", notatka: "" })).toEqual({ url: "https://x.pl/z.jpg", wlasciciel: null, notatka: null }));
  it("zielony status tylko z notatką o zgodzie", () => {
    expect(schematLicencji.safeParse({ licencja: "ZIELONY", notatka: "" }).success).toBe(false);
    expect(schematLicencji.safeParse({ licencja: "ZIELONY", notatka: "zgoda e-mail 2026-12-01" }).success).toBe(true);
    expect(schematLicencji.safeParse({ licencja: "CZERWONY", notatka: "" }).success).toBe(true);
    expect(schematProducenta.safeParse({ strona: "", licencjaZdjec: "ZIELONY", licencjaSchematow: "CZERWONY", notatkaZgody: "" }).success).toBe(false);
  });
});
