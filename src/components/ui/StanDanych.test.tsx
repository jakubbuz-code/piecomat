import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { DemoOznaczenie, DoWeryfikacji, Szacunek, Wartosc, liczbaPl } from "./StanDanych";
import { Demo, Odznaka } from "./Odznaka";

describe("stany danych", () => {
  it("liczby po polsku z twardą spacją, także 4-cyfrowe", () => {
    expect(liczbaPl(8630)).toBe("8 630");
    expect(liczbaPl(45490)).toBe("45 490");
    expect(liczbaPl(10.8)).toBe("10,8");
  });

  it("Wartosc: null → do weryfikacji, liczba z jednostką, szacunek z ≈", () => {
    expect(renderToStaticMarkup(<Wartosc wartosc={null} jednostka="kW" />)).toContain("do weryfikacji");
    const html = renderToStaticMarkup(<Wartosc wartosc={10.8} jednostka="kW" />);
    expect(html).toContain("10,8");
    expect(html).toContain("kW");
    expect(renderToStaticMarkup(<Wartosc wartosc={2300} jednostka="zł" szacunek />)).toContain("≈");
    expect(renderToStaticMarkup(<Szacunek zrodlo="kalkulator">2 300 zł</Szacunek>)).toContain("Źródło: kalkulator");
  });

  it("DoWeryfikacji: dawne API bez dzieci i nowe z wartością", () => {
    expect(renderToStaticMarkup(<DoWeryfikacji />)).toContain("do weryfikacji");
    expect(renderToStaticMarkup(<DoWeryfikacji>12 kW</DoWeryfikacji>)).toContain("do-weryfikacji");
  });

  it("demo: kreskowanie zamiast czarnej pigułki", () => {
    const html = renderToStaticMarkup(<Demo />);
    expect(html).toContain("demo-kreskowanie");
    expect(html).not.toContain("bg-granat");
    expect(renderToStaticMarkup(<DemoOznaczenie className="karta">x</DemoOznaczenie>)).toContain("data-demo");
    expect(renderToStaticMarkup(<DemoOznaczenie demo={false}>x</DemoOznaczenie>)).not.toContain("data-demo");
    expect(renderToStaticMarkup(<Odznaka rodzaj="zum">Lista ZUM</Odznaka>)).toContain("Lista ZUM");
  });
});
