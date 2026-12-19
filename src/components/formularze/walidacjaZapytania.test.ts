import { describe, expect, it } from "vitest";
import { bladPola, KOMUNIKATY } from "./walidacjaZapytania";

describe("walidacja inline formularza zapytania", () => {
  it("telefon: 9 cyfr, także z +48 i spacjami", () => {
    expect(bladPola("telefon", "+48 600 100 200")).toBeNull();
    expect(bladPola("telefon", "600-100-20")).toBe(KOMUNIKATY.telefon);
  });
  it("e-mail opcjonalny, ale poprawny", () => {
    expect(bladPola("email", "")).toBeNull();
    expect(bladPola("email", "jan@poczta")).toBe(KOMUNIKATY.email);
  });
  it("kod, imię, termin, pora", () => {
    expect(bladPola("kod", "32-020")).toBeNull();
    expect(bladPola("kod", "32020")).toBe(KOMUNIKATY.kod);
    expect(bladPola("imie", "J")).toBe(KOMUNIKATY.imie);
    expect(bladPola("termin", "pilne")).toBeNull();
    expect(bladPola("pora", "")).toBe(KOMUNIKATY.pora);
    expect(bladPola("pora", "wieczor")).toBeNull();
  });
});
