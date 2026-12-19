import { describe, expect, it } from "vitest";
import { mozeOcenic, mozePobrac, mozeWyswietlic, plikiKlientaWidoczne, type OpisPliku } from "@/lib/pliki/dostep";

const zdjecie = (o: Partial<OpisPliku> = {}): OpisPliku => ({ status: "ZOLTY", typ: "image/jpeg", instalatorId: null, zapytanie: { instalatorId: "i1", status: "PRZYJETE" }, usunieto: null, ...o });

describe("dostęp do plików", () => {
  it("instalator widzi tylko zdjęcia swoich zapytań, bez odrzuconych", () => {
    expect(mozePobrac({ rola: "instalator", instalatorId: "i1" }, zdjecie())).toBe(true);
    expect(mozePobrac({ rola: "instalator", instalatorId: "i2" }, zdjecie())).toBe(false);
    expect(mozePobrac({ rola: "instalator", instalatorId: "i1" }, zdjecie({ status: "CZERWONY" }))).toBe(false);
    expect(mozePobrac({ rola: "instalator" }, zdjecie())).toBe(false);
  });
  it("przed przyjęciem zapytania instalator nie pobiera ani nie ocenia plików klienta", () => {
    for (const status of ["PRZYDZIELONE", "NOWE", "DO_RECZNEGO_PRZYDZIALU", "ODRZUCONE", "WYGASLE"] as const) {
      const p = zdjecie({ zapytanie: { instalatorId: "i1", status } });
      expect(mozePobrac({ rola: "instalator", instalatorId: "i1" }, p)).toBe(false);
      expect(mozeOcenic({ rola: "instalator", instalatorId: "i1" }, p)).toBe(false);
      expect(plikiKlientaWidoczne(status)).toBe(false);
    }
    for (const status of ["PRZYJETE", "KONTAKT", "OFERTA", "WYGRANA"] as const) {
      expect(mozePobrac({ rola: "instalator", instalatorId: "i1" }, zdjecie({ zapytanie: { instalatorId: "i1", status } }))).toBe(true);
      expect(plikiKlientaWidoczne(status)).toBe(true);
    }
    expect(mozePobrac({ rola: "nadzor" }, zdjecie({ zapytanie: { instalatorId: "i1", status: "PRZYDZIELONE" } }))).toBe(true);
  });
  it("dokumenty firmy: właściciel i nadzór; usunięte (RODO) dla nikogo", () => {
    const dok = zdjecie({ instalatorId: "i1", zapytanie: null, typ: "application/pdf" });
    expect(mozePobrac({ rola: "instalator", instalatorId: "i1" }, dok)).toBe(true);
    expect(mozePobrac({ rola: "instalator", instalatorId: "i2" }, dok)).toBe(false);
    expect(mozePobrac({ rola: "nadzor" }, dok)).toBe(true);
    expect(mozePobrac({ rola: "admin" }, zdjecie({ usunieto: new Date() }))).toBe(false);
  });
  it("wyświetlanie dopiero po zielonym statusie, PDF i HEIC zawsze do pobrania", () => {
    expect(mozeWyswietlic({ status: "ZOLTY", typ: "image/jpeg" })).toBe(false);
    expect(mozeWyswietlic({ status: "ZIELONY", typ: "image/jpeg" })).toBe(true);
    expect(mozeWyswietlic({ status: "ZIELONY", typ: "application/pdf" })).toBe(false);
    expect(mozeWyswietlic({ status: "ZIELONY", typ: "image/heic" })).toBe(false);
  });
  it("ocena: instalator tylko zdjęcia swoich zapytań, dokumenty firm tylko nadzór", () => {
    expect(mozeOcenic({ rola: "instalator", instalatorId: "i1" }, zdjecie())).toBe(true);
    expect(mozeOcenic({ rola: "instalator", instalatorId: "i2" }, zdjecie())).toBe(false);
    expect(mozeOcenic({ rola: "instalator", instalatorId: "i1" }, zdjecie({ instalatorId: "i1", zapytanie: null }))).toBe(false);
    expect(mozeOcenic({ rola: "nadzor" }, zdjecie({ instalatorId: "i1", zapytanie: null }))).toBe(true);
  });
});
