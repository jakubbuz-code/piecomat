import { describe, expect, it } from "vitest";
import {
  TrescRegulyAntysmogowej, dozwoloneWRegionie, obecneWersje, pustaTresc, regulaDlaRegionu, trescPusta,
  type WierszRegulyAntysmogowej,
} from "@/lib/antysmog/reguly";

// Treści reguł w testach są umowne (fikstury), NIE są to przepisy żadnego województwa.
const d = (s: string) => new Date(s);
const DZIS = d("2026-12-05");
let n = 0;
const r = (x: Omit<Partial<WierszRegulyAntysmogowej>, "tresc"> & { tresc?: Partial<TrescRegulyAntysmogowej> } = {}): WierszRegulyAntysmogowej => ({
  grupa: `g${++n}`, wersja: 1, woj: "testowe", gmina: null, obowiazujeOd: null, obowiazujeDo: null, ...x,
  tresc: TrescRegulyAntysmogowej.parse(x.tresc ?? {}),
});

describe("dozwoloneWRegionie", () => {
  it("brak reguły → brak_reguly", () => {
    expect(dozwoloneWRegionie({ kategoria: "kociol-pellet" }, [], "testowe", null, DZIS).status).toBe("brak_reguly");
    expect(dozwoloneWRegionie({ kategoria: "kociol-pellet" }, [r({ tresc: { zakazanePaliwa: ["pellet"] } })], null, null, DZIS).status).toBe("brak_reguly");
  });

  it("reguła z pustą treścią → brak_reguly (treść do uzupełnienia)", () => {
    expect(trescPusta(pustaTresc())).toBe(true);
    expect(dozwoloneWRegionie({ kategoria: "kociol-pellet" }, [r()], "testowe", null, DZIS).status).toBe("brak_reguly");
  });

  it("zakazana kategoria → niedozwolone z powodem", () => {
    const w = dozwoloneWRegionie({ kategoria: "kociol-ekogroszek" }, [r({ tresc: { zakazaneKategorie: ["kociol-ekogroszek"], nazwaUchwaly: "Uchwała testowa" } })], "testowe", null, DZIS);
    expect(w.status).toBe("niedozwolone");
    expect(w.powod).toContain("Uchwała testowa");
  });

  it("zakazane paliwo → niedozwolone dla kategorii na to paliwo, pompa dozwolona", () => {
    const reg = [r({ tresc: { zakazanePaliwa: ["drewno"] } })];
    expect(dozwoloneWRegionie({ kategoria: "kociol-zgazowujacy-drewno" }, reg, "testowe", null, DZIS).status).toBe("niedozwolone");
    expect(dozwoloneWRegionie({ kategoria: "kociol-drewno-pellet" }, reg, "testowe", null, DZIS).status).toBe("niedozwolone");
    expect(dozwoloneWRegionie({ kategoria: "kociol-pellet" }, reg, "testowe", null, DZIS).status).toBe("dozwolone");
    expect(dozwoloneWRegionie({ kategoria: "pompa-ciepla-powietrze-woda" }, reg, "testowe", null, DZIS).status).toBe("dozwolone");
  });

  it("wymóg ekoprojektu: nie → niedozwolone, nieznane → do weryfikacji, tak → dozwolone", () => {
    const reg = [r({ tresc: { wymagaEkoprojektu: true } })];
    expect(dozwoloneWRegionie({ kategoria: "kociol-pellet", ekoprojekt: "nie" }, reg, "testowe", null, DZIS).status).toBe("niedozwolone");
    expect(dozwoloneWRegionie({ kategoria: "kociol-pellet", ekoprojekt: "nieznane" }, reg, "testowe", null, DZIS).status).toBe("do_weryfikacji");
    expect(dozwoloneWRegionie({ kategoria: "kociol-pellet", ekoprojekt: "tak" }, reg, "testowe", null, DZIS).status).toBe("dozwolone");
    expect(dozwoloneWRegionie({ kategoria: "pompa-ciepla-powietrze-woda", ekoprojekt: "nie" }, reg, "testowe", null, DZIS).status).toBe("dozwolone");
  });

  it("wyjątek gminny ma pierwszeństwo przed regułą wojewódzką (wielkość liter bez znaczenia)", () => {
    const reg = [r({ tresc: { wymagaEkoprojektu: true } }), r({ gmina: "testowo", tresc: { zakazanePaliwa: ["pellet", "drewno", "wegiel"] } })];
    expect(dozwoloneWRegionie({ kategoria: "kociol-pellet", ekoprojekt: "tak" }, reg, "testowe", "Testowo", DZIS).status).toBe("niedozwolone");
    expect(dozwoloneWRegionie({ kategoria: "kociol-pellet", ekoprojekt: "tak" }, reg, "testowe", "Inna", DZIS).status).toBe("dozwolone");
  });

  it("daty obowiązywania: reguła przyszła jeszcze nie działa, wygasła już nie działa", () => {
    const reg = [r({ obowiazujeOd: d("2027-01-01"), tresc: { zakazanePaliwa: ["drewno"] } }), r({ obowiazujeDo: d("2026-01-01"), tresc: { zakazanePaliwa: ["pellet"] } })];
    expect(dozwoloneWRegionie({ kategoria: "kociol-zgazowujacy-drewno" }, reg, "testowe", null, DZIS).status).toBe("brak_reguly");
    expect(dozwoloneWRegionie({ kategoria: "kociol-zgazowujacy-drewno" }, reg, "testowe", null, d("2027-02-01")).status).toBe("niedozwolone");
    expect(dozwoloneWRegionie({ kategoria: "kociol-pellet" }, reg, "testowe", null, d("2025-06-01")).status).toBe("niedozwolone");
  });

  it("reguła innego województwa nie ma wpływu", () => {
    expect(dozwoloneWRegionie({ kategoria: "kociol-pellet" }, [r({ woj: "inne", tresc: { zakazanePaliwa: ["pellet"] } })], "testowe", null, DZIS).status).toBe("brak_reguly");
  });
});

describe("historia wersji", () => {
  it("obecna treść = najwyższa wersja w grupie; starsze wersje nie obowiązują", () => {
    const v1 = r({ grupa: "A", wersja: 1, tresc: { zakazanePaliwa: ["pellet"] } });
    const v2 = { ...v1, wersja: 2, tresc: TrescRegulyAntysmogowej.parse({ zakazanePaliwa: [] , opis: "zniesiono zakaz" }) };
    expect(obecneWersje([v1, v2])).toEqual([v2]);
    expect(dozwoloneWRegionie({ kategoria: "kociol-pellet" }, [v1, v2], "testowe", null, DZIS).status).toBe("dozwolone");
  });

  it("nowa wersja z datą końca wyłącza regułę – stara wersja nie wraca", () => {
    const v1 = r({ grupa: "B", wersja: 1, tresc: { zakazanePaliwa: ["pellet"] } });
    const v2 = { ...v1, wersja: 2, obowiazujeDo: d("2026-06-01") };
    expect(regulaDlaRegionu([v1, v2], "testowe", null, DZIS)).toBeNull();
  });

  it("dwie grupy w regionie: obowiązuje ta z późniejszą datą „od”", () => {
    const stara = r({ obowiazujeOd: d("2020-01-01"), tresc: { opis: "stara" } });
    const nowa = r({ obowiazujeOd: d("2026-10-01"), tresc: { opis: "nowa" } });
    expect(regulaDlaRegionu([stara, nowa], "testowe", null, DZIS)?.tresc.opis).toBe("nowa");
    expect(regulaDlaRegionu([stara, nowa], "testowe", null, d("2026-01-01"))?.tresc.opis).toBe("stara");
  });

  it("remis daty „od” między grupami: obowiązuje reguła zapisana później (utworzono)", () => {
    const od = d("2026-10-01");
    const wczesniej = r({ wersja: 5, obowiazujeOd: od, utworzono: d("2026-10-02T10:00:00Z"), tresc: { opis: "wcześniej" } });
    const pozniej = r({ wersja: 1, obowiazujeOd: od, utworzono: d("2026-10-03T10:00:00Z"), tresc: { opis: "później" } });
    expect(regulaDlaRegionu([wczesniej, pozniej], "testowe", null, DZIS)?.tresc.opis).toBe("później");
    expect(regulaDlaRegionu([pozniej, wczesniej], "testowe", null, DZIS)?.tresc.opis).toBe("później");
  });
});

describe("wyjątki gminne z pustą treścią", () => {
  it("gminna reguła bez treści jest pomijana – obowiązuje wojewódzka", () => {
    const woj = r({ tresc: { zakazanePaliwa: ["pellet"] } });
    const pustaGmina = r({ gmina: "testowo" });
    expect(regulaDlaRegionu([woj, pustaGmina], "testowe", "Testowo", DZIS)).toBe(woj);
    expect(dozwoloneWRegionie({ kategoria: "kociol-pellet" }, [woj, pustaGmina], "testowe", "Testowo", DZIS).status).toBe("niedozwolone");
  });

  it("pusta nowsza gminna nie przesłania starszej uzupełnionej gminnej", () => {
    const gminaStara = r({ gmina: "testowo", obowiazujeOd: d("2020-01-01"), tresc: { opis: "gmina" } });
    const gminaPusta = r({ gmina: "testowo", obowiazujeOd: d("2026-01-01") });
    expect(regulaDlaRegionu([gminaStara, gminaPusta, r({ tresc: { opis: "woj" } })], "testowe", "testowo", DZIS)?.tresc.opis).toBe("gmina");
  });
});

