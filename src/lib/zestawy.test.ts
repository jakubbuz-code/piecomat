import { describe, expect, it } from "vitest";
import { zbudujZestaw, regulaDla } from "@/lib/zestawy";
import { produkty } from "@/lib/demo/katalog";

describe("zestawy", () => {
  it("elementy kominowe „musi” trafiają do BOM automatycznie", () => {
    const z = zbudujZestaw({ kategoria: "kociol-pellet", mocKw: 14, klasa: "srednia", woj: "małopolskie", powiat: "Kraków", komin: "bez_wkladu" })!;
    expect(z.bom.some((b) => b.rodzaj === "komin" && b.nazwa.includes("Wkład"))).toBe(true);
    expect(z.zalecenia.some((b) => b.nazwa.includes("Regulator"))).toBe(true);
  });
  it("komin z wkładem → bez wkładu w BOM", () => {
    const z = zbudujZestaw({ kategoria: "kociol-pellet", mocKw: 14, klasa: "srednia", woj: "małopolskie", powiat: "Kraków", komin: "z_wkladem" })!;
    expect(z.bom.some((b) => b.nazwa.includes("Wkład"))).toBe(false);
  });
  it("niezatwierdzony schemat producenta nie jest używany", () => {
    const gaz = produkty.find((p) => p.kategoria === "kociol-gazowy")!;
    expect(regulaDla(gaz)).toBeNull();
    const z = zbudujZestaw({ kategoria: "kociol-gazowy", mocKw: 10, klasa: "srednia", woj: "małopolskie", powiat: "Kraków", komin: "z_wkladem" })!;
    expect(z.schemat).toBeNull();
    expect(z.doWeryfikacji.join(" ")).toContain("schematu");
  });
  it("brak cennika w regionie → suma null (wycena po kontakcie)", () => {
    const z = zbudujZestaw({ kategoria: "kociol-pellet", mocKw: 14, klasa: "srednia", woj: "podlaskie", powiat: "białostocki", komin: "z_wkladem" })!;
    expect(z.suma).toBeNull();
  });
  it("produkty z danych startowych nie mają wymyślonych wartości", () => {
    for (const p of produkty.filter((x) => !x.demo)) {
      expect(p.mocKw).toBeNull();
      expect(p.cenaBrutto).toBeNull();
      expect(p.status).toBe("do_weryfikacji");
      expect(p.wymogiKominowe.every((w) => w.wartosc === null)).toBe(true);
    }
  });
  it("dotacja nie jest liczona bez reguł z dokumentów programu", () => {
    const z = zbudujZestaw({ kategoria: "pompa-ciepla-powietrze-woda", mocKw: 9, klasa: "srednia", woj: "małopolskie", powiat: "Kraków", komin: "brak" })!;
    expect(z.dotacja).toBeNull();
  });
});
