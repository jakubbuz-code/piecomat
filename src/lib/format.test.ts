import { describe, expect, it } from "vitest";
import { lata } from "./format";

describe("lata – odmiana", () => {
  it("1 rok, 2–4 lata, 5+ lat, 12–14 lat, 22 lata", () => {
    expect([1, 2, 4, 5, 10, 12, 14, 22, 25].map(lata)).toEqual(["1 rok", "2 lata", "4 lata", "5 lat", "10 lat", "12 lat", "14 lat", "22 lata", "25 lat"]);
  });
  it("ułamki w dopełniaczu", () => expect(lata(2.5)).toBe("2,5 roku"));
});
