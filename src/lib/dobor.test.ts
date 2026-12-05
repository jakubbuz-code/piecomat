import { describe, expect, it } from "vitest";
import { dobierz, mocWskaznikowa, type DaneDomu } from "@/lib/dobor";

const dom: DaneDomu = {
  kodPocztowy: "30-001", metraz: 140, rokBudowy: "1996-2008", ocieplenie: "czesciowe",
  paliwo: "nie_wiem", zuzycie: null, ogrzewanie: "grzejniki", osoby: 4,
};

describe("silnik doboru – testy rozsądku", () => {
  it("wynik rośnie z metrażem", () => {
    expect(dobierz({ ...dom, metraz: 200 }).mocKw).toBeGreaterThan(dobierz({ ...dom, metraz: 100 }).mocKw);
  });
  it("wynik maleje z ociepleniem", () => {
    const brak = mocWskaznikowa(140, "1996-2008", "brak");
    const czesc = mocWskaznikowa(140, "1996-2008", "czesciowe");
    const pelne = mocWskaznikowa(140, "1996-2008", "pelne");
    expect(brak).toBeGreaterThan(czesc);
    expect(czesc).toBeGreaterThan(pelne);
  });
  it("starszy dom potrzebuje więcej mocy", () => {
    expect(mocWskaznikowa(140, "do1980", "czesciowe")).toBeGreaterThan(mocWskaznikowa(140, "od2017", "czesciowe"));
  });
  it("wynik mieści się w przedziale wskaźników ze specyfikacji", () => {
    const w = dobierz(dom);
    expect(w.mocKw).toBeGreaterThanOrEqual((140 * 80) / 1000);
    expect(w.mocKw).toBeLessThanOrEqual((140 * 100) / 1000);
  });
  it("„nie wiem” daje wartości uśrednione i pokazuje założenia", () => {
    const w = dobierz({ ...dom, metraz: null, rokBudowy: "nie_wiem", ocieplenie: "nie_wiem" });
    expect(w.mocKw).toBeGreaterThan(0);
    expect(w.zalozenia.length).toBeGreaterThanOrEqual(3);
  });
  it("duża rozbieżność metod oznacza zapytanie do weryfikacji", () => {
    const w = dobierz({ ...dom, paliwo: "wegiel", zuzycie: 12 });
    expect(w.mocZuzyciaKw).not.toBeNull();
    expect(w.doWeryfikacji).toBe(true);
  });
  it("brak zatwierdzonego zużycia C.W.U. daje „do weryfikacji”, nie liczbę", () => {
    const w = dobierz(dom);
    expect(w.cwu.zasobnikL).toBeNull();
    expect(w.cwu.status).toBe("do_weryfikacji");
  });
  it("podłogówka → W35, grzejniki → W55", () => {
    expect(dobierz({ ...dom, ogrzewanie: "podlogowka" }).temperaturaZasilania).toBe("W35");
    expect(dobierz(dom).temperaturaZasilania).toBe("W55");
  });
});
