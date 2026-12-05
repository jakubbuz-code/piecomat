import { describe, expect, it } from "vitest";
import { mozeOcenic, mozePobrac, mozeWyswietlic, type OpisPliku } from "@/lib/pliki/dostep";

const zdjecie = (o: Partial<OpisPliku> = {}): OpisPliku => ({ status: "ZOLTY", typ: "image/jpeg", instalatorId: null, zapytanie: { instalatorId: "i1" }, usunieto: null, ...o });

describe("dostęp do plików", () => {
  it("instalator widzi tylko zdjęcia swoich zapytań, bez odrzuconych", () => {
    expect(mozePobrac({ rola: "instalator", instalatorId: "i1" }, zdjecie())).toBe(true);
    expect(mozePobrac({ rola: "instalator", instalatorId: "i2" }, zdjecie())).toBe(false);
    expect(mozePobrac({ rola: "instalator", instalatorId: "i1" }, zdjecie({ status: "CZERWONY" }))).toBe(false);
    expect(mozePobrac({ rola: "instalator" }, zdjecie())).toBe(false);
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
