import { describe, expect, it } from "vitest";
import { dataGodzina } from "./format";
import { dodajDni, dzienWarszawa, koniecDniaWarszawa, poczatekDniaWarszawa } from "./czas";

describe("czas polski", () => {
  it("data kalendarzowa w Europe/Warsaw niezależnie od UTC", () => {
    expect(dzienWarszawa(new Date("2026-12-05T23:30:00Z"))).toBe("2026-12-06");
    expect(dzienWarszawa(new Date("2026-07-05T21:59:00Z"))).toBe("2026-07-05");
    expect(dzienWarszawa(new Date("2026-07-05T22:00:00Z"))).toBe("2026-07-06");
  });
  it("granice dni zimą, latem i w dniach zmiany czasu", () => {
    expect(poczatekDniaWarszawa("2026-12-05").toISOString()).toBe("2026-12-04T23:00:00.000Z");
    expect(poczatekDniaWarszawa("2026-07-05").toISOString()).toBe("2026-07-04T22:00:00.000Z");
    expect(poczatekDniaWarszawa("2026-03-29").toISOString()).toBe("2026-03-28T23:00:00.000Z");
    expect(poczatekDniaWarszawa("2026-10-25").toISOString()).toBe("2026-10-24T22:00:00.000Z");
    expect(koniecDniaWarszawa("2026-12-05").toISOString()).toBe("2026-12-05T22:59:59.999Z");
    expect(dodajDni("2026-12-31", 1)).toBe("2027-01-01");
  });
  it("dataGodzina w czasie polskim", () => {
    expect(dataGodzina(new Date("2026-12-05T23:30:00Z"))).toMatch(/6 gru.*00:30/);
  });
});
