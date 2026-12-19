import { describe, expect, it } from "vitest";
import { obszarZFormularza, parsujPowiaty, schematCertyfikatu, schematKontaktu, stanCertyfikatu } from "./obszar";

const fd = (pary: [string, string][]) => { const f = new FormData(); for (const [k, v] of pary) f.append(k, v); return f; };
const DOZW = { wojewodztwa: ["12", "14"], kategorie: ["kociol-pellet", "pompa-ciepla-powietrze-woda"] };

describe("panel instalatora – obszar i certyfikaty", () => {
  it("powiaty: normalizacja, bez duplikatów, odrzuca znaki spoza nazw", () => {
    expect(parsujPowiaty(" Wielicki, krakowski\nwielicki ")).toEqual({ ok: true, powiaty: ["wielicki", "krakowski"] });
    expect(parsujPowiaty("")).toEqual({ ok: true, powiaty: [] });
    expect(parsujPowiaty("<script>").ok).toBe(false);
  });

  it("obszar z formularza: województwa i kategorie tylko z listy dozwolonych", () => {
    expect(obszarZFormularza(fd([["wojewodztwo", "12"], ["powiaty_12", "wielicki"], ["kategoria", "kociol-pellet"]]), DOZW))
      .toEqual({ ok: true, dane: { obszary: [{ wojewodztwoId: "12", powiaty: ["wielicki"] }], kategorie: ["kociol-pellet"] } });
    expect(obszarZFormularza(fd([["wojewodztwo", "99"], ["kategoria", "kociol-pellet"]]), DOZW).ok).toBe(false);
    expect(obszarZFormularza(fd([["wojewodztwo", "12"], ["kategoria", "inna"]]), DOZW).ok).toBe(false);
    expect(obszarZFormularza(fd([["kategoria", "kociol-pellet"]]), DOZW).ok).toBe(false);
    expect(obszarZFormularza(fd([["wojewodztwo", "12"]]), DOZW).ok).toBe(false);
  });

  it("stan certyfikatu: ważny, wygasa, wygasł, bez daty", () => {
    const teraz = new Date("2026-12-05T12:00:00Z");
    expect(stanCertyfikatu(new Date("2027-06-01T00:00:00Z"), teraz).stan).toBe("wazny");
    expect(stanCertyfikatu(new Date("2026-12-20T00:00:00Z"), teraz)).toEqual({ stan: "wygasa", dni: 15 });
    expect(stanCertyfikatu(new Date("2026-12-01T00:00:00Z"), teraz).stan).toBe("wygasl");
    expect(stanCertyfikatu(null, teraz)).toEqual({ stan: "bez_daty", dni: null });
  });

  it("kontakt i certyfikat: walidacja", () => {
    expect(schematKontaktu.safeParse({ osobaKontaktowa: "Jan", telefon: "+48 600 000 000", email: "a@b.pl", adres: "" }).data?.adres).toBeNull();
    expect(schematKontaktu.safeParse({ osobaKontaktowa: "Jan", telefon: "abc", email: "a@b.pl" }).success).toBe(false);
    expect(schematCertyfikatu.safeParse({ rodzaj: "oc", nazwa: "Polisa", wazneDo: "2027-01-31" }).data?.wazneDo.toISOString()).toBe("2027-01-31T22:59:59.999Z");
    // Czas letni: koniec dnia w Polsce = 21:59:59.999 UTC.
    expect(schematCertyfikatu.safeParse({ rodzaj: "oc", nazwa: "Polisa", wazneDo: "2027-07-31" }).data?.wazneDo.toISOString()).toBe("2027-07-31T21:59:59.999Z");
    expect(schematCertyfikatu.safeParse({ rodzaj: "oc", nazwa: "Polisa", wazneDo: "2027-02-31" }).success).toBe(false);
    expect(schematCertyfikatu.safeParse({ rodzaj: "inne", nazwa: "X", wazneDo: "2027-01-31" }).success).toBe(false);
  });
});
