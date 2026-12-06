import { describe, expect, it } from "vitest";
import { grupa, grupyWspolczynnikow, LIMITY_WSPOLCZYNNIKOW, parsujZapis, rozwiazGrupe, szkicAktualny, walidujFormularzSzkicu, walidujFormularzZatwierdzenia, walidujPola, zapisWspolczynnikaZSeedu, zbudujWspolczynniki } from "./wspolczynniki";

describe("współczynniki doboru – źródła wartości", () => {
  it("bez zapisów w bazie: tylko wartości ze specyfikacji (W/m², próg 25%), reszta null", () => {
    const w = zbudujWspolczynniki({}, false);
    expect(w.wskaznikiWm2["do1980"]).toEqual([150, 200]);
    expect(w.wskaznikiWm2["od2017"]).toEqual([40, 60]);
    expect(w.progRozbieznosci).toBe(0.25);
    expect(w.rownowazneGodziny).toBeNull();
    expect(w.pozycjaOcieplenia.czesciowe).toBeNull();
    expect(w.paliwa.wegiel.kWhNaJednostke).toBeNull();
    expect(w.domyslne).toEqual({ metraz: null, rok: null, osoby: null });
    expect(Object.values(w.cwu).every((x) => x === null)).toBe(true);
    expect(w.zrodla["dobor.wskazniki_w_m2"]).toBe("spec");
    expect(w.zrodla["dobor.rownowazne_godziny"]).toBe("brak");
  });
  it("tryb pokazowy bez bazy: wartości demo z oznaczeniem, C.W.U. nadal puste", () => {
    const w = zbudujWspolczynniki({}, true);
    expect(w.rownowazneGodziny).toBe(2000);
    expect(w.zrodla["dobor.rownowazne_godziny"]).toBe("demo");
    expect(w.cwu.litryNaOsobe).toBeNull();
  });
  it("wartość zatwierdzona ma pierwszeństwo przed specyfikacją; zapis demo oznaczony „demo”", () => {
    const w = zbudujWspolczynniki({ "dobor.prog_rozbieznosci": { wartosc: { procent: 30 } }, "dobor.rownowazne_godziny": { wartosc: { godziny: 1800 }, demo: true } }, false);
    expect(w.progRozbieznosci).toBe(0.3);
    expect(w.zrodla["dobor.prog_rozbieznosci"]).toBe("nadzor");
    expect(w.zrodla["dobor.rownowazne_godziny"]).toBe("demo");
  });
  it("niespójny przedział W/m² (min > max) nie jest używany", () => {
    const w = zbudujWspolczynniki({ "dobor.wskazniki_w_m2": { wartosc: { do1980_min: 210, do1980_max: 200 } } }, false);
    expect(w.wskaznikiWm2.do1980).toBeNull();
    expect(w.wskaznikiWm2.od2017).toBeNull(); // grupa zatwierdzona bez tych pól → brak, nie spec
  });
  it("szkic nie jest wartością używaną", () => {
    const z = parsujZapis({ wartosc: null, szkic: { wartosc: { godziny: 1500 }, zaproponowal: "a@b", kiedy: "2026-12-01" } });
    expect(z.szkic?.wartosc.godziny).toBe(1500);
    const r = rozwiazGrupe(grupa("dobor.rownowazne_godziny")!, z, false);
    expect(r.zrodlo).toBe("brak");
    expect(r.pola.godziny).toBeNull();
  });
  it("niepoprawny JSON z bazy = brak wartości", () => {
    expect(parsujZapis("x").wartosc).toBeNull();
    expect(parsujZapis({ wartosc: [1, 2] }).wartosc).toBeNull();
  });
  it("każda grupa ma etykiety i pola; wartości ze specyfikacji tylko dla W/m² i progu (horyzont porównania bez wartości domyślnej)", () => {
    expect(grupyWspolczynnikow.filter((g) => g.spec).map((g) => g.klucz).sort()).toEqual(["dobor.prog_rozbieznosci", "dobor.wskazniki_w_m2"]);
    for (const g of grupyWspolczynnikow) expect(g.pola.length).toBeGreaterThan(0);
  });
});

describe("walidacja formularza panelu", () => {
  const ocieplenie = grupa("dobor.pozycja_ocieplenia")!;
  it("puste pole = null (do weryfikacji), przecinek dziesiętny", () => {
    const w = walidujPola(ocieplenie, { brak: "1", czesciowe: "0,5", pelne: "", nie_wiem: "" });
    expect(w.ok && w.wartosc).toEqual({ brak: 1, czesciowe: 0.5, pelne: null, nie_wiem: null });
  });
  it("monotoniczność: słabsze ocieplenie nie może dawać mniejszej mocy", () => {
    const w = walidujPola(ocieplenie, { brak: "0.2", czesciowe: "0.5", pelne: "0" });
    expect(w.ok).toBe(false);
  });
  it("granice pól i liczby", () => {
    expect(walidujPola(ocieplenie, { brak: "1.5" }).ok).toBe(false);
    expect(walidujPola(grupa("dobor.rownowazne_godziny")!, { godziny: "abc" }).ok).toBe(false);
    expect(walidujPola(grupa("dobor.rownowazne_godziny")!, { godziny: "9000" }).ok).toBe(false);
  });
  it("W/m²: min ≤ max i obie granice razem", () => {
    const g = grupa("dobor.wskazniki_w_m2")!;
    expect(walidujPola(g, { do1980_min: "200", do1980_max: "150" }).ok).toBe(false);
    expect(walidujPola(g, { do1980_min: "150" }).ok).toBe(false);
    expect(walidujPola(g, { do1980_min: "150", do1980_max: "200" }).ok).toBe(true);
  });
  it("pole wyboru przyjmuje tylko znane wartości", () => {
    const g = grupa("dobor.dane_domyslne")!;
    expect(walidujPola(g, { rok: "1996-2008" }).ok).toBe(true);
    expect(walidujPola(g, { rok: "1950" }).ok).toBe(false);
  });
});

describe("formularze współczynników (zod)", () => {
  const g = grupa("dobor.dane_domyslne")!;
  it("szkic: znany klucz, limity długości, reguły pól bez zmian", () => {
    expect(walidujFormularzSzkicu({ klucz: g.klucz, pola: { rok: "1996-2008" } }).ok).toBe(true);
    expect(walidujFormularzSzkicu({ klucz: "nieznany", pola: {} }).ok).toBe(false);
    expect(walidujFormularzSzkicu({ klucz: "x".repeat(LIMITY_WSPOLCZYNNIKOW.klucz + 1), pola: {} }).ok).toBe(false);
    expect(walidujFormularzSzkicu({ klucz: g.klucz, notatka: "n".repeat(LIMITY_WSPOLCZYNNIKOW.notatka + 1), pola: {} }).ok).toBe(false);
    expect(walidujFormularzSzkicu({ klucz: g.klucz, pola: { rok: "1".repeat(LIMITY_WSPOLCZYNNIKOW.pole + 1) } }).ok).toBe(false);
    expect(walidujFormularzSzkicu({ klucz: g.klucz, pola: { rok: "1950" } }).ok).toBe(false);
    const w = walidujFormularzSzkicu({ klucz: g.klucz, notatka: "  ", pola: {} });
    expect(w.ok && w.notatka).toBeNull();
    expect(w.ok && Object.values(w.wartosc).every((v) => v === null)).toBe(true); // puste = do weryfikacji
  });
  it("zatwierdzenie: wymaga znacznika szkicu i zatwierdza tylko widzianą wersję", () => {
    expect(walidujFormularzZatwierdzenia({ klucz: g.klucz }).ok).toBe(false);
    expect(walidujFormularzZatwierdzenia({ klucz: g.klucz, szkic: "2026-12-01T10:00:00.000Z" }).ok).toBe(true);
    const zapis = { wartosc: null, szkic: { wartosc: { rok: "1996-2008" }, zaproponowal: "a@x", kiedy: "2026-12-01T10:00:00.000Z" } };
    expect(szkicAktualny(zapis, "2026-12-01T10:00:00.000Z")).toBe(true);
    expect(szkicAktualny(zapis, "2026-12-01T09:00:00.000Z")).toBe(false);
    expect(szkicAktualny({ wartosc: null, szkic: null }, "2026-12-01T10:00:00.000Z")).toBe(false);
    expect(szkicAktualny({ wartosc: null, szkic: { ...zapis.szkic, kiedy: "" } }, "")).toBe(false);
  });
});

describe("seed – współczynniki pokazowe", () => {
  const demo = grupyWspolczynnikow.find((x) => x.demo)!.demo!;
  it("w trybie demo zatwierdzone z oznaczeniem demo", () => {
    const z = zapisWspolczynnikaZSeedu(demo, true);
    expect(z.zatwierdzil).not.toBeNull();
    expect(z.wartosc.demo).toBe(true);
    expect(z.wartosc.wartosc).toEqual(demo);
  });
  it("poza trybem demo tylko szkic: brak zatwierdzenia i wartości używanej w doborze", () => {
    const z = zapisWspolczynnikaZSeedu(demo, false);
    expect(z.zatwierdzil).toBeNull();
    expect(z.wartosc.wartosc).toBeNull();
    expect(z.wartosc.szkic?.wartosc).toEqual(demo);
    expect(parsujZapis(JSON.parse(JSON.stringify(z.wartosc))).szkic?.wartosc).toEqual(demo);
  });
});

describe("założenia porównania źródeł ciepła (8a)", () => {
  it("bez zapisu w bazie: ceny, sprawności i horyzont null (do weryfikacji) – bez wartości ze specyfikacji", () => {
    const w = zbudujWspolczynniki({}, false);
    expect(Object.values(w.porownanie.cenyEnergii).every((v) => v === null)).toBe(true);
    expect(Object.values(w.porownanie.sprawnosci).every((v) => v === null)).toBe(true);
    expect(w.porownanie.horyzontLat).toBeNull();
    expect(w.zrodla["porownanie.horyzont"]).toBe("brak");
    expect(w.zrodla["porownanie.ceny_energii"]).toBe("brak");
    // Tryb demo bez bazy: horyzont z wartości pokazowej oznaczonej „demo”.
    const d = zbudujWspolczynniki({}, true);
    expect(d.porownanie.horyzontLat).toBe(15);
    expect(d.zrodla["porownanie.horyzont"]).toBe("demo");
  });
  it("tryb demo bez bazy: ceny pokazowe oznaczone demo; zatwierdzona wartość z bazy wygrywa", () => {
    const d = zbudujWspolczynniki({}, true);
    expect(d.porownanie.cenyEnergii.pellet).toBe(0.33);
    expect(d.porownanie.cenyEnergii.olej).toBeNull();
    expect(d.zrodla["porownanie.ceny_energii"]).toBe("demo");
    const z = zbudujWspolczynniki({ "porownanie.ceny_energii": { wartosc: { pellet: 0.4 } } }, false);
    expect(z.porownanie.cenyEnergii.pellet).toBe(0.4);
    expect(z.porownanie.cenyEnergii.prad).toBeNull();
    expect(z.zrodla["porownanie.ceny_energii"]).toBe("nadzor");
  });
  it("walidacja pól ceny: puste dozwolone, ujemne odrzucone", () => {
    const def = grupa("porownanie.ceny_energii")!;
    expect(walidujPola(def, { prad: "" }).ok).toBe(true);
    expect(walidujPola(def, { prad: "-1" }).ok).toBe(false);
  });
});
