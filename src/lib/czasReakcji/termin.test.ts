import { describe, expect, it } from "vitest";
import { domyslneUstawieniaCzasu as U, swieta, terminPrzyjecia, czasPolski, sprawdzUstawienia } from "./termin";

const pl = (d: Date) => { const c = czasPolski(d); return `${c.data} ${String(c.godzina).padStart(2, "0")}:${String(c.minuta).padStart(2, "0")}`; };

describe("święta", () => {
  it("2026: Wielkanoc 5.04, Boże Ciało 4.06, Wigilia", () => {
    const s = swieta(2026);
    for (const d of ["2026-04-05", "2026-04-06", "2026-05-24", "2026-06-04", "2026-12-24", "2026-11-11"]) expect(s.has(d)).toBe(true);
    expect(s.has("2026-04-07")).toBe(false);
  });
  it("Wigilia nie jest dniem wolnym przed 2025", () => expect(swieta(2024).has("2024-12-24")).toBe(false));
});

describe("termin przyjęcia", () => {
  it("w godzinach pracy: +2 h", () => {
    expect(pl(terminPrzyjecia(new Date("2026-12-07T09:00:00Z"), U))).toBe("2026-12-07 12:00"); // pon. 10:00 PL
  });
  it("przechodzi przez koniec dnia na następny dzień roboczy", () => {
    expect(pl(terminPrzyjecia(new Date("2026-12-07T16:00:00Z"), U))).toBe("2026-12-08 11:00"); // pon. 17:00 → wt. 11:00
  });
  it("sobota czeka do poniedziałku", () => {
    expect(pl(terminPrzyjecia(new Date("2026-12-05T11:00:00Z"), U))).toBe("2026-12-07 12:00");
  });
  it("omija święto (Wigilia, czwartek) i Boże Narodzenie", () => {
    expect(pl(terminPrzyjecia(new Date("2026-12-23T16:30:00Z"), U))).toBe("2026-12-28 11:30"); // śr. 17:30 → pon. 28.12
  });
  it("osobny limit dla dni wolnych liczony zegarowo", () => {
    expect(pl(terminPrzyjecia(new Date("2026-12-05T11:00:00Z"), { ...U, limitWolnyMin: 240 }))).toBe("2026-12-05 16:00");
  });
  it("walidacja ustawień", () => {
    expect(sprawdzUstawienia(U)).toBeNull();
    expect(sprawdzUstawienia({ ...U, godzinaOd: 18, godzinaDo: 8 })).not.toBeNull();
    expect(sprawdzUstawienia({ ...U, dniRobocze: [] })).not.toBeNull();
  });
});
