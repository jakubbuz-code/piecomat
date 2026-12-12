import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { TabliczkaZnamionowa } from "./TabliczkaZnamionowa";
import { przykladTabliczki } from "./przyklady";

describe("TabliczkaZnamionowa", () => {
  it("renderuje kartę domu jako ciemną tabliczkę z liczbami po polsku", () => {
    const html = renderToStaticMarkup(<TabliczkaZnamionowa {...przykladTabliczki} />);
    expect(html).toContain("tabliczka-ciemna");
    expect(html).toContain("10,8");
    expect(html).toContain("od 9,6 do 12 kW");
    expect(html).toContain("nr PCM-DEMO-0001");
    expect(html).toContain("11.12.2026");
    expect(html).toContain("demo");
  });

  it("brak wartości pokazuje „do weryfikacji”, nigdy zero", () => {
    const html = renderToStaticMarkup(<TabliczkaZnamionowa tytul="Model X" wiersze={[{ parametr: "Moc minimalna", wartosc: null, jednostka: "kW" }]} />);
    expect(html).toContain("do weryfikacji");
    expect(html).not.toMatch(/>0</);
    expect(html).not.toContain("tabliczka-ciemna");
  });

  it("urządzenie: technologia, pieczątki i przypis źródła", () => {
    const html = renderToStaticMarkup(
      <TabliczkaZnamionowa rodzaj="urzadzenie" tytul="DemoTherm Air 12" technologia="pompa" pieczatki={["Lista ZUM"]}
        wiersze={[{ parametr: "SCOP (35°C)", wartosc: 4.6, miejsca: 2, zrodlo: { zrodlo: "karta producenta", data: "2026-12-01" } }]} />,
    );
    expect(html).toContain("Pompa ciepła");
    expect(html).toContain("Lista ZUM");
    expect(html).toContain("4,6");
    expect(html).toContain("Źródło: karta producenta · stan na 01.12.2026");
  });
});
