import { describe, expect, it } from "vitest";
import { czasWarszawy } from "@/lib/strefaCzasowa";
import { dniSpotkania, etykietaDnia, godzinySpotkania, polaczTermin } from ".";

describe("termin spotkania – polski format", () => {
  it("etykieta dnia dd.mm.rrrr z dniem tygodnia", () => {
    expect(etykietaDnia("2026-12-21")).toBe("pon. 21.12.2026");
    expect(etykietaDnia("2027-01-03")).toBe("niedz. 03.01.2027");
  });
  it("lista dni zaczyna się od dziś i przechodzi przez koniec roku", () => {
    const d = dniSpotkania("2026-12-30", 4);
    expect(d.map(([w]) => w)).toEqual(["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
    expect(d[0][1]).toBe("dziś, śr. 30.12.2026");
    expect(d[1][1]).toBe("jutro, czw. 31.12.2026");
  });
  it("godziny 24-godzinne co 15 min", () => {
    const g = godzinySpotkania(6, 22, 15);
    expect(g[0]).toBe("06:00");
    expect(g.at(-1)).toBe("22:00");
    expect(g).toContain("17:45");
    expect(g.some((x) => /AM|PM/.test(x))).toBe(false);
  });
  it("łączy w format zrozumiały dla serwera", () => {
    expect(polaczTermin("2026-12-21", "09:30")).toBe("2026-12-21T09:30");
    expect(czasWarszawy(polaczTermin("2026-12-21", "09:30"))?.toISOString()).toBe("2026-12-21T08:30:00.000Z");
    expect(polaczTermin("", "09:30")).toBe("");
    expect(polaczTermin("2026-12-21", "")).toBe("");
  });
});
