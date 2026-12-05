import { describe, expect, it } from "vitest";
import { statystykiCzasuReakcji } from "./statystyki";

const t = (min: number) => new Date(Date.UTC(2026, 11, 7, 9) + min * 60_000);

describe("statystyki czasu reakcji", () => {
  it("mediana przyjęcia i skuteczność", () => {
    const [s] = statystykiCzasuReakcji([
      { instalatorId: "a", przydzielono: t(0), zakonczono: t(10), wynik: "PRZYJETY" },
      { instalatorId: "a", przydzielono: t(0), zakonczono: t(30), wynik: "PRZYJETY" },
      { instalatorId: "a", przydzielono: t(0), zakonczono: t(120), wynik: "WYGASLY" },
      { instalatorId: "a", przydzielono: t(0), zakonczono: null, wynik: "AKTYWNY" },
    ]);
    expect(s).toMatchObject({ przydzielone: 4, przyjete: 2, wygasle: 1, medianaMin: 20, skutecznosc: 67 });
  });
  it("bez przyjęć mediana jest pusta", () => {
    expect(statystykiCzasuReakcji([{ instalatorId: "b", przydzielono: t(0), zakonczono: t(5), wynik: "ODRZUCONY" }])[0].medianaMin).toBeNull();
  });
});
