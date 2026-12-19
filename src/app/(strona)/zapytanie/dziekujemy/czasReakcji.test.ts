import { describe, expect, it } from "vitest";
import { opisCzasuReakcji, opisDni, opisLimitu } from "./czasReakcji";
import { domyslneUstawieniaCzasu } from "@/lib/czasReakcji/termin";

describe("opis czasu reakcji na stronie podziękowania", () => {
  it("bierze limit i godziny z konfiguracji", () => {
    expect(opisCzasuReakcji({ ...domyslneUstawieniaCzasu, limitRoboczyMin: 120, godzinaOd: 10, godzinaDo: 18, dniRobocze: [1, 2, 3, 4, 5], maksPrzekazan: 2 }))
      .toEqual({ limit: "2 godzin", godziny: "pn–pt, 10:00–18:00", przekazania: 2 });
  });
  it("brak ustawień, moduł wyłączony albo zero przekazań = do weryfikacji (null)", () => {
    expect(opisCzasuReakcji(null)).toBeNull();
    expect(opisCzasuReakcji({ ...domyslneUstawieniaCzasu, wlaczony: false })).toBeNull();
    expect(opisCzasuReakcji({ ...domyslneUstawieniaCzasu, maksPrzekazan: 0 })).toBeNull();
  });
  it("odmiana i dni", () => {
    expect(opisLimitu(60)).toBe("1 godziny");
    expect(opisLimitu(90)).toBe("90 minut");
    expect(opisDni([1, 3, 5])).toBe("pn, śr, pt");
  });
});
