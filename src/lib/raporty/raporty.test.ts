import { describe, expect, it } from "vitest";
import { doCsv, komorka } from "./csv";
import { raportZapytan, zakresDat, zrodloRuchu } from "./agregacje";

describe("CSV", () => {
  it("cudzysłowy, średniki, BOM", () => {
    expect(doCsv(["a", "b"], [["x;y", 'p"q']])).toBe('﻿a;b\r\n"x;y";"p""q"\r\n');
  });
  it("blokuje formuły, zostawia liczby ujemne", () => {
    expect(komorka("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(komorka("@SUM")).toBe("'@SUM");
    expect(komorka("-12,5")).toBe("-12,5");
    expect(komorka(null)).toBe("");
  });
});

describe("raport zapytań", () => {
  const l = [
    { wojewodztwo: "małopolskie", kategoria: "kociol-pellet", zrodlo: { utm_source: "google", utm_medium: "cpc" }, status: "PRZYJETE" },
    { wojewodztwo: "małopolskie", kategoria: "kociol-pellet", zrodlo: {}, status: "WYGRANA" },
    { wojewodztwo: null, kategoria: null, zrodlo: null, status: "PRZYDZIELONE" },
    { wojewodztwo: "śląskie", kategoria: "kociol-pellet", zrodlo: {}, status: "OCZEKUJE_NA_SMS" },
  ];
  it("lejek i grupy bez niepotwierdzonych SMS", () => {
    const r = raportZapytan(l);
    expect(r.razem).toBe(3);
    expect(r.niepotwierdzoneSms).toBe(1);
    expect(r.lejek.map((e) => e.liczba)).toEqual([3, 2, 1]);
    expect(r.wojewodztwa[0]).toEqual({ nazwa: "małopolskie", liczba: 2 });
    expect(r.zrodla.find((z) => z.nazwa === "google / cpc")?.liczba).toBe(1);
  });
  it("źródło z gclid", () => expect(zrodloRuchu({ gclid: "x" })).toBe("google / cpc (gclid)"));
  it("zakres dat: domyślnie 30 dni, zamiana kolejności, „do” włącznie", () => {
    const t = new Date("2026-12-05T10:00:00Z");
    expect(zakresDat(undefined, undefined, t)).toMatchObject({ odS: "2026-11-06", doS: "2026-12-05" });
    const z = zakresDat("2026-12-10", "2026-12-01", t);
    expect([z.odS, z.doS]).toEqual(["2026-12-01", "2026-12-10"]);
    // Granice dni w czasie polskim (zima UTC+1): 01.12 00:00 = 30.11 23:00Z, koniec 10.12 = 10.12 23:00Z.
    expect(z.od.toISOString()).toBe("2026-11-30T23:00:00.000Z");
    expect(z.doWyl.toISOString()).toBe("2026-12-10T23:00:00.000Z");
    expect(zakresDat("zle", "2026-13-40", t).doS).toBe("2026-12-05");
  });
  it("zakres dat: „dziś” wg czasu polskiego, także tuż po północy i latem", () => {
    expect(zakresDat(undefined, undefined, new Date("2026-12-05T23:30:00Z")).doS).toBe("2026-12-06");
    expect(zakresDat("2026-07-01", "2026-07-01").od.toISOString()).toBe("2026-06-30T22:00:00.000Z");
  });
});
