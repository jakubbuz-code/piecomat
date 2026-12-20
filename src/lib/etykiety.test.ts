import { describe, expect, it } from "vitest";
import { czytelnyKlucz, etykietaKategorii, etykietaOcieplenia, etykietaPaliwa, etykietaRokuBudowy, etykietaTerminu, etykietaTrybuRozliczenia, etykietaWersji } from "./etykiety";

describe("etykiety wartości technicznych", () => {
  it("nie pokazuje surowych kluczy", () => {
    expect(etykietaKategorii("kociol-pellet")).toBe("Kotły na pellet");
    expect(etykietaOcieplenia("czesciowe")).toBe("ocieplenie częściowe");
    expect(etykietaTrybuRozliczenia("za_spotkanie")).toMatch(/^za umówione spotkanie/);
    expect(etykietaTerminu("do_3_miesiecy")).toBe("W ciągu 3 miesięcy");
    expect(etykietaRokuBudowy("1980-1995")).toBe("1980–1995");
    expect(etykietaWersji("srednia")).toBe("Średnia");
    expect(etykietaPaliwa("wegiel")).toBe("węgiel / ekogroszek");
  });
  it("nieznane i puste wartości", () => {
    expect(etykietaKategorii(null)).toBe("brak danych");
    expect(etykietaKategorii("nowa_kategoria")).toBe("nowa kategoria");
    expect(czytelnyKlucz("nie_wiem")).toBe("nie wiem");
    expect(etykietaWersji(null, "—")).toBe("—");
  });
});
