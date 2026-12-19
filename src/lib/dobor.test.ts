import { describe, expect, it } from "vitest";
import { dobierz, mocWskaznikowa, mocZuzycia, policzCwu, zakresWskaznikowy, type DaneDomu } from "@/lib/dobor";
import { przedzialyRokuBudowy } from "@/lib/konfiguracja";
import { zbudujWspolczynniki, type ZapisWspolczynnika } from "@/lib/silnik/wspolczynniki";

// Fikstura: wartości UMOWNE do testów rozsądku – nie są danymi technicznymi ani wartościami produkcyjnymi.
const zapis = (wartosc: ZapisWspolczynnika["wartosc"]): ZapisWspolczynnika => ({ wartosc });
const pelne = zbudujWspolczynniki({
  "dobor.pozycja_ocieplenia": zapis({ brak: 1, czesciowe: 0.5, pelne: 0, nie_wiem: 0.5 }),
  "dobor.rownowazne_godziny": zapis({ godziny: 2000 }),
  "dobor.paliwa": zapis({ wegiel_kwh: 7000, wegiel_sprawnosc: 0.6, gaz_kwh: 10, gaz_sprawnosc: 0.9 }),
  "dobor.dane_domyslne": zapis({ metraz: 120, rok: "1996-2008", osoby: 3 }),
  "dobor.cwu": zapis({ litry_na_osobe: 50, mnoznik_zasobnika: 1.5, krok_zasobnika: 50, moc_na_osobe: 0.25 }),
  "dobor.zakres_metrazu": zapis({ min: 30, max: 500 }),
}, false);
/** Baza bez żadnych zatwierdzonych wartości (tylko spec: W/m² i próg 25%). */
const pusta = zbudujWspolczynniki({}, false);

const dom: DaneDomu = {
  kodPocztowy: "30-001", metraz: 140, rokBudowy: "1996-2008", ocieplenie: "czesciowe",
  paliwo: "nie_wiem", zuzycie: null, ogrzewanie: "grzejniki", osoby: 4,
};

describe("silnik doboru – testy rozsądku", () => {
  it("moc rośnie monotonicznie z metrażem", () => {
    let poprzednia = 0;
    for (const m of [40, 80, 120, 160, 250, 400]) {
      const w = dobierz({ ...dom, metraz: m }, pelne).mocKw!;
      expect(w).toBeGreaterThan(poprzednia);
      poprzednia = w;
    }
  });
  it("moc maleje z ociepleniem (każdy okres budowy)", () => {
    for (const p of przedzialyRokuBudowy) {
      const brak = mocWskaznikowa(pelne, 140, p.klucz, "brak")!;
      const czesc = mocWskaznikowa(pelne, 140, p.klucz, "czesciowe")!;
      const ocieplony = mocWskaznikowa(pelne, 140, p.klucz, "pelne")!;
      expect(brak).toBeGreaterThan(czesc);
      expect(czesc).toBeGreaterThan(ocieplony);
    }
  });
  it("starszy dom potrzebuje więcej mocy (przy tym samym ociepleniu)", () => {
    const moce = przedzialyRokuBudowy.map((p) => mocWskaznikowa(pelne, 140, p.klucz, "czesciowe")!);
    for (let i = 1; i < moce.length; i++) expect(moce[i]).toBeLessThan(moce[i - 1]);
  });
  it("wynik metody wskaźnikowej mieści się w konfigurowalnym przedziale W/m²", () => {
    for (const p of przedzialyRokuBudowy) {
      for (const o of ["brak", "czesciowe", "pelne", "nie_wiem"] as const) {
        const [min, max] = zakresWskaznikowy(pelne, 140, p.klucz)!;
        const w = mocWskaznikowa(pelne, 140, p.klucz, o)!;
        expect(w).toBeGreaterThanOrEqual(min);
        expect(w).toBeLessThanOrEqual(max);
      }
    }
    expect(zakresWskaznikowy(pelne, 140, "1996-2008")).toEqual([(140 * 80) / 1000, (140 * 100) / 1000]);
  });
  it("obie metody dają spójny wynik dla typowego domu (bez flagi rozbieżności)", () => {
    // 140 m², 1996–2008, częściowe → ok. 12,6 kW wskaźnikowo; zużycie dobrane tak, by metoda zużycia dała podobną moc.
    const w = dobierz({ ...dom, paliwo: "wegiel", zuzycie: 6 }, pelne);
    expect(w.mocZuzyciaKw).not.toBeNull();
    expect(w.rozbieznosc!).toBeLessThan(0.25);
    expect(w.doWeryfikacji).toBe(false);
    expect(w.mocCoKw).toBeCloseTo((w.mocWskaznikowaKw! + w.mocZuzyciaKw!) / 2, 0);
  });
  it("duża rozbieżność metod oznacza zapytanie do weryfikacji (próg ze specyfikacji 25%)", () => {
    const w = dobierz({ ...dom, paliwo: "wegiel", zuzycie: 12 }, pelne);
    expect(w.doWeryfikacji).toBe(true);
    expect(w.powodyWeryfikacji.join(" ")).toContain("oględziny");
  });
  it("metoda zużycia rośnie ze zużyciem, a bez współczynników daje null", () => {
    expect(mocZuzycia(pelne, "wegiel", 8)!).toBeGreaterThan(mocZuzycia(pelne, "wegiel", 4)!);
    expect(mocZuzycia(pelne, "pellet", 4)).toBeNull(); // brak wartości opałowej pelletu w fiksturze
    expect(mocZuzycia(pusta, "wegiel", 4)).toBeNull();
  });
  it("„nie wiem” daje wartości uśrednione i pokazuje założenia", () => {
    const w = dobierz({ ...dom, metraz: null, rokBudowy: "nie_wiem", ocieplenie: "nie_wiem", osoby: null }, pelne);
    expect(w.mocKw).toBeGreaterThan(0);
    expect(w.zalozenia.join(" ")).toContain("120 m²");
    expect(w.zalozenia.join(" ")).toContain("1996–2008");
    expect(w.zalozenia.join(" ")).toContain("Liczba osób przyjęta jako 3");
  });
});

describe("C.W.U.", () => {
  it("pojemność zasobnika i moc rosną z liczbą osób", () => {
    let zas = 0; let moc = 0;
    for (const n of [1, 2, 4, 6, 8]) {
      const c = policzCwu(pelne, n);
      expect(c.status).toBe("policzone");
      expect(c.zasobnikL!).toBeGreaterThanOrEqual(zas);
      expect(c.mocKw!).toBeGreaterThan(moc);
      zas = c.zasobnikL!; moc = c.mocKw!;
    }
    expect(policzCwu(pelne, 8).zasobnikL!).toBeGreaterThan(policzCwu(pelne, 1).zasobnikL!);
  });
  it("zasobnik zaokrąglony w górę do kroku z konfiguracji", () => {
    // 4 os. × 50 l × 1,5 = 300 l; 3 os. → 225 l → 250 l
    expect(policzCwu(pelne, 4).zasobnikL).toBe(300);
    expect(policzCwu(pelne, 3).zasobnikL).toBe(250);
  });
  it("moc łączna = C.O. + C.W.U. i rośnie z liczbą osób", () => {
    const a = dobierz({ ...dom, osoby: 2 }, pelne);
    const b = dobierz({ ...dom, osoby: 5 }, pelne);
    expect(a.mocCoKw).toBe(b.mocCoKw);
    expect(b.mocKw!).toBeGreaterThan(a.mocKw!);
    expect(a.mocKw).toBeCloseTo(a.mocCoKw! + a.cwu.mocKw!, 5);
  });
  it("brak zatwierdzonego zużycia C.W.U. daje „do weryfikacji”, nie liczbę", () => {
    const w = dobierz(dom, pusta);
    expect(w.cwu.zasobnikL).toBeNull();
    expect(w.cwu.mocKw).toBeNull();
    expect(w.cwu.status).toBe("do_weryfikacji");
    expect(w.zalozenia.join(" ")).toContain("C.W.U. – do weryfikacji");
  });
  it("brak liczby osób (i brak wartości uśrednionej) → do weryfikacji", () => {
    expect(policzCwu(pelne, null).status).toBe("do_weryfikacji");
    expect(dobierz({ ...dom, osoby: null }, pusta).cwu.zasobnikL).toBeNull();
  });
});

describe("brak danych i granice", () => {
  it("bez zatwierdzonej poprawki na ocieplenie: moc null (do weryfikacji), ale przedział ze specyfikacji", () => {
    const w = dobierz(dom, pusta);
    expect(w.mocKw).toBeNull();
    expect(w.mocWskaznikowaKw).toBeNull();
    expect(w.zakresWskaznikowyKw).toEqual([11.2, 14]);
    expect(w.doWeryfikacji).toBe(true);
    expect(w.powodyWeryfikacji.join(" ")).toContain("do weryfikacji");
  });
  it("„nie wiem” bez zatwierdzonych wartości uśrednionych → do weryfikacji, nie zgadujemy", () => {
    const w = dobierz({ ...dom, metraz: null }, pusta);
    expect(w.mocKw).toBeNull();
    expect(w.powodyWeryfikacji.join(" ")).toContain("metrażu");
    const r = dobierz({ ...dom, rokBudowy: "nie_wiem" }, pusta);
    expect(r.mocKw).toBeNull();
    expect(r.powodyWeryfikacji.join(" ")).toContain("roku budowy");
  });
  it("brak wskaźników W/m² dla okresu → do weryfikacji", () => {
    const bezWsk = { ...pelne, wskaznikiWm2: { ...pelne.wskaznikiWm2, "1996-2008": null } };
    const w = dobierz(dom, bezWsk);
    expect(w.mocKw).toBeNull();
    expect(w.powodyWeryfikacji.join(" ")).toContain("W/m²");
  });
  it("metraż poza konfigurowalnym zakresem → do weryfikacji (oględziny)", () => {
    expect(dobierz({ ...dom, metraz: 20 }, pelne).doWeryfikacji).toBe(true);
    expect(dobierz({ ...dom, metraz: 900 }, pelne).doWeryfikacji).toBe(true);
    expect(dobierz({ ...dom, metraz: 30 }, pelne).doWeryfikacji).toBe(false);
    expect(dobierz({ ...dom, metraz: 500 }, pelne).doWeryfikacji).toBe(false);
  });
  it("brak zatwierdzonego progu rozbieżności → do weryfikacji przy dwóch metodach", () => {
    const w = dobierz({ ...dom, paliwo: "wegiel", zuzycie: 6 }, { ...pelne, progRozbieznosci: null });
    expect(w.doWeryfikacji).toBe(true);
  });
  it("tylko metoda zużycia, gdy wskaźnikowa niedostępna", () => {
    const w = dobierz({ ...dom, paliwo: "wegiel", zuzycie: 6 }, { ...pelne, pozycjaOcieplenia: { ...pelne.pozycjaOcieplenia, czesciowe: null } });
    expect(w.mocWskaznikowaKw).toBeNull();
    expect(w.mocCoKw).toBe(w.mocZuzyciaKw);
  });
  it("podłogówka → W35, grzejniki/mieszane → W55, nie wiem → do weryfikacji", () => {
    expect(dobierz({ ...dom, ogrzewanie: "podlogowka" }, pelne).temperaturaZasilania).toBe("W35");
    expect(dobierz(dom, pelne).temperaturaZasilania).toBe("W55");
    expect(dobierz({ ...dom, ogrzewanie: "mieszane" }, pelne).temperaturaZasilania).toBe("W55");
    expect(dobierz({ ...dom, ogrzewanie: "nie_wiem" }, pelne).temperaturaZasilania).toBe("do_weryfikacji");
    expect(dobierz(dom, pelne).sugestie.join(" ")).toContain("grzejników");
  });
  it("oznaczenie demo tylko przy wartościach pokazowych", () => {
    expect(dobierz(dom, pelne).demo).toBe(false);
    expect(dobierz(dom, zbudujWspolczynniki({}, true)).demo).toBe(true);
  });
});
