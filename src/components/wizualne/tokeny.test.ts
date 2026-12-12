import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { kolory, koloryTechnologii, kontrast, technologiaZKategorii } from "./tokeny";

const css = readFileSync(path.resolve(import.meta.dirname, "../../app/globals.css"), "utf8").toLowerCase();

describe("tokeny kolorów", () => {
  it("są zgodne z globals.css", () => {
    const pary: [string, string][] = [
      ["--color-granat", kolory.atrament], ["--color-biel", kolory.papier], ["--color-ramka", kolory.linia],
      ["--color-pomocniczy", kolory.tekst2], ["--color-zar", kolory.zar], ["--color-plomien", kolory.plomien],
      ["--color-dotacja", kolory.dotacja], ["--color-ramka-pola", kolory.ramkaPola], ["--color-weryfikacja-tekst", kolory.weryfikacjaTekst],
      ...Object.entries(koloryTechnologii).map(([k, v]) => [`--color-tech-${k}`, v] as [string, string]),
    ];
    for (const [zmienna, wartosc] of pary) expect(css).toContain(`${zmienna}: ${wartosc.toLowerCase()};`);
  });

  it("spełniają WCAG AA dla tekstu (4,5:1)", () => {
    expect(kontrast(kolory.atrament, kolory.papier)).toBeGreaterThanOrEqual(4.5);
    expect(kontrast(kolory.tekst2, kolory.karta)).toBeGreaterThanOrEqual(4.5);
    expect(kontrast(kolory.tekst2, kolory.papier)).toBeGreaterThanOrEqual(4.5);
    expect(kontrast("#FFFFFF", kolory.zar)).toBeGreaterThanOrEqual(4.5);
    expect(kontrast(kolory.dotacja, kolory.karta)).toBeGreaterThanOrEqual(4.5);
    expect(kontrast(kolory.dotacja, kolory.papier)).toBeGreaterThanOrEqual(4.5);
    expect(kontrast(kolory.weryfikacjaTekst, kolory.weryfikacjaTlo)).toBeGreaterThanOrEqual(4.5);
    expect(kontrast(kolory.papier, kolory.atrament)).toBeGreaterThanOrEqual(4.5);
  });

  it("elementy graficzne mają min. 3:1 (WCAG 1.4.11)", () => {
    expect(kontrast(kolory.ramkaPola, kolory.karta)).toBeGreaterThanOrEqual(3);
    for (const k of Object.values(koloryTechnologii)) expect(kontrast(k, kolory.karta)).toBeGreaterThanOrEqual(3);
  });

  it("płomień nie nadaje się na tekst na jasnym tle (dlatego tylko akcent danych)", () => {
    expect(kontrast(kolory.plomien, kolory.karta)).toBeLessThan(3);
  });

  it("rozpoznaje technologię po kategorii", () => {
    expect(technologiaZKategorii("pompa-ciepla-powietrze-woda")).toBe("pompa");
    expect(technologiaZKategorii("kociol-gazowy")).toBe("gaz");
    expect(technologiaZKategorii("kociol-zgazowujacy-drewno")).toBe("drewno");
    expect(technologiaZKategorii("kociol-pellet")).toBe("pellet");
    expect(technologiaZKategorii("klimatyzacja")).toBe("klima");
    expect(technologiaZKategorii("cos-innego")).toBeNull();
  });
});
