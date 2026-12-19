import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { PasmoMocy, ocenDopasowanie, osMocy, zakresModelu } from "./PasmoMocy";
import { przykladPasmaMocy } from "./przyklady";

const dom = { min: 9.6, max: 12 };

describe("PasmoMocy – logika", () => {
  it("ocenia dopasowanie wyłącznie z przedziałów", () => {
    expect(ocenDopasowanie({ mocMin: 3, mocMax: 14 }, dom)).toBe("pasuje");
    expect(ocenDopasowanie({ mocMin: 3, mocMax: 10 }, dom)).toBe("na-granicy");
    expect(ocenDopasowanie({ mocMin: 2, mocMax: 8 }, dom)).toBe("za-mala");
    expect(ocenDopasowanie({ mocMin: 14, mocMax: 30 }, dom)).toBe("przewymiarowana");
    expect(ocenDopasowanie({ mocMin: null, mocMax: null }, dom)).toBe("brak-danych");
    expect(ocenDopasowanie({ mocMin: 3, mocMax: 14 }, null)).toBe("bez-oceny");
    expect(ocenDopasowanie({ mocMin: 3, mocMax: 14 }, { min: null, max: null })).toBe("bez-oceny");
  });

  it("sama moc nominalna nie daje „przewymiarowania” (brak minimum modulacji)", () => {
    expect(ocenDopasowanie({ mocMin: null, mocMax: 20 }, dom)).toBe("pasuje");
    expect(zakresModelu({ mocMin: null, mocMax: 20 })).toEqual([20, 20]);
  });

  it("buduje czytelną oś", () => {
    const os = osMocy([3, 14, 9.6, 12]);
    expect(os.od).toBe(0);
    expect(os.do).toBeGreaterThanOrEqual(14);
    expect(os.podzialki[0]).toBe(0);
    expect(osMocy([], [0, 25]).podzialki).toEqual([0, 5, 10, 15, 20, 25]);
  });
});

describe("PasmoMocy – render", () => {
  it("pokazuje pasmo domu, modele i stany", () => {
    const html = renderToStaticMarkup(<PasmoMocy {...przykladPasmaMocy} tytul="Które modele trafiają w Twój dom" />);
    expect(html).toContain("9,6–12 kW");
    expect(html).toContain("pokrywa");
    expect(html).toContain('data-dopasowanie="pasuje"');
    expect(html).toContain('data-dopasowanie="brak-danych"');
    expect(html).toContain("zakres do weryfikacji");
    expect(html).toContain("demo");
  });

  it("bez zapotrzebowania nie ocenia i mówi „do weryfikacji”", () => {
    const html = renderToStaticMarkup(<PasmoMocy zapotrzebowanie={null} modele={przykladPasmaMocy.modele} />);
    expect(html).toContain("do weryfikacji");
    expect(html).not.toContain('data-dopasowanie="pasuje"');
  });
});
