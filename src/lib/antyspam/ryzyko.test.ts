import { describe, expect, it } from "vitest";
import { domyslneReguly, nietypowyNumer, ocenRyzyko, type SygnalyZgloszenia } from "@/lib/antyspam/ryzyko";

const zwykle: SygnalyZgloszenia = { telefon: "601234567", imie: "Anna", email: null, czasWypelnieniaS: 35, zgloszenZIpOstatniaGodz: 0 };

describe("ocena ryzyka zgłoszenia", () => {
  it("zwykłe zgłoszenie przechodzi bez kodu SMS", () => {
    expect(ocenRyzyko(zwykle)).toEqual({ punkty: 0, powody: [], decyzja: "przyjmij" });
  });
  it("wiele zgłoszeń z jednego IP → SMS", () => {
    expect(ocenRyzyko({ ...zwykle, zgloszenZIpOstatniaGodz: 5 }).decyzja).toBe("sms");
  });
  it("nietypowy numer → SMS", () => {
    for (const t of ["111111111", "123456789", "987654321", "123123123", "012345678"]) expect(nietypowyNumer(t)).toBe(true);
    expect(nietypowyNumer("601234567")).toBe(false);
    expect(ocenRyzyko({ ...zwykle, telefon: "111111111" }).decyzja).toBe("sms");
  });
  it("kumulacja sygnałów bota → blokada", () => {
    const o = ocenRyzyko({ ...zwykle, telefon: "123456789", czasWypelnieniaS: 0.8, zgloszenZIpOstatniaGodz: 9, imie: "http://spam" });
    expect(o.decyzja).toBe("blokuj");
    expect(o.powody.length).toBeGreaterThanOrEqual(3);
  });
  it("nadzór może włączyć SMS globalnie", () => {
    expect(ocenRyzyko(zwykle, { ...domyslneReguly, smsGlobalnie: true }).decyzja).toBe("sms");
  });
});
