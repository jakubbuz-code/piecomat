import { describe, expect, it } from "vitest";
import {
  DaneRegulyDotacji, parsujDaneReguly, parsujDochod, poziomZDochodu, pustaRegula, regulaDlaKlienta, regulaNaDzien, szacunekDotacji,
  type DaneSzacunku, type RegulaDotacjiWiersz,
} from "@/lib/dotacje/reguly";

// Kwoty i progi w testach to wartości umowne (fikstury), NIE dane programu Czyste Powietrze.
const d = (s: string) => new Date(s);
const PRZED = d("2026-12-05T12:00:00Z");
const PO = d("2027-01-01T00:30:00+01:00");

const regula = (dane: Record<string, unknown> = {}, x: Partial<RegulaDotacjiWiersz> = {}): RegulaDotacjiWiersz => ({
  wersja: 1, obowiazujeOd: null, obowiazujeDo: null, dane: DaneRegulyDotacji.parse(dane), ...x,
});
const wypelniona = (kategoria: string) =>
  regula({
    progi: {
      najwyzszy: { maksDochodWieloosobowe: 100, maksDochodJednoosobowe: 150 },
      podwyzszony: { maksDochodWieloosobowe: 200, maksDochodJednoosobowe: 250 },
      podstawowy: { maksDochodWieloosobowe: 300, maksDochodJednoosobowe: 350 },
    },
    kwoty: {
      [kategoria]: {
        podstawowy: { kwotaMax: 1000, procentKosztow: 40 },
        podwyzszony: { kwotaMax: 2000, procentKosztow: 70 },
        najwyzszy: { kwotaMax: 3000, procentKosztow: null },
      },
    },
  });
const dane = (x: Partial<DaneSzacunku> = {}): DaneSzacunku => ({ kategoria: "kociol-pellet", data: PRZED, zMontazem: true, ...x });

describe("struktura reguły", () => {
  it("pusta reguła ma wszystkie liczby null i flagę bez montażu = nie", () => {
    const r = pustaRegula();
    expect(r.progi.podstawowy.maksDochodWieloosobowe).toBeNull();
    expect(r.progi.najwyzszy.maksDochodJednoosobowe).toBeNull();
    expect(r.kwoty).toEqual({});
    expect(r.zestawBezMontazuKwalifikowany).toBe(false);
  });
  it("niepoprawny JSON z bazy daje pustą regułę zamiast zgadywania", () => {
    expect(parsujDaneReguly({ progi: "zle" })).toEqual(pustaRegula());
    expect(parsujDaneReguly(null)).toEqual(pustaRegula());
  });
  it("odrzuca ujemne kwoty i procent ponad 100", () => {
    expect(DaneRegulyDotacji.safeParse({ kwoty: { x: { podstawowy: { kwotaMax: -1 } } } }).success).toBe(false);
    expect(DaneRegulyDotacji.safeParse({ kwoty: { x: { podstawowy: { procentKosztow: 101 } } } }).success).toBe(false);
  });
});

describe("regulaNaDzien", () => {
  it("nowsza wersja zastępuje starsze dopiero od swojej daty „od”", () => {
    const r1 = regula({}, { wersja: 1 });
    const r2 = regula({}, { wersja: 2, obowiazujeOd: d("2027-01-01") });
    expect(regulaNaDzien([r1, r2], PRZED)?.wersja).toBe(1);
    expect(regulaNaDzien([r2, r1], d("2027-02-01"))?.wersja).toBe(2);
    expect(regulaNaDzien([], PRZED)).toBeNull();
  });

  it("wygasła najnowsza wersja nie przywraca starszej", () => {
    const r1 = regula({}, { wersja: 1 });
    const r2 = regula({}, { wersja: 2, obowiazujeOd: d("2026-06-01"), obowiazujeDo: d("2026-11-01") });
    expect(regulaNaDzien([r1, r2], d("2026-03-01"))?.wersja).toBe(1);
    expect(regulaNaDzien([r1, r2], d("2026-07-01"))?.wersja).toBe(2);
    expect(regulaNaDzien([r1, r2], PRZED)).toBeNull();
    // Wersja bez daty „od” z datą końca w przeszłości – nic nie obowiązuje (nie wracamy do v1).
    expect(regulaNaDzien([r1, regula({}, { wersja: 3, obowiazujeDo: d("2026-01-01") })], PRZED)).toBeNull();
  });

  it("wersja z wyższym numerem i wcześniejszą datą „od” zastępuje starszą z późniejszą datą", () => {
    const r1 = regula({}, { wersja: 1, obowiazujeOd: d("2027-01-01") });
    const r2 = regula({}, { wersja: 2, obowiazujeOd: d("2026-01-01") });
    expect(regulaNaDzien([r1, r2], d("2027-02-01"))?.wersja).toBe(2);
  });
});

describe("progi dochodowe", () => {
  it("progi muszą rosnąć zgodnie z poziomami (komunikat po polsku)", () => {
    const zle = DaneRegulyDotacji.safeParse({ progi: { najwyzszy: { maksDochodWieloosobowe: 300 }, podstawowy: { maksDochodWieloosobowe: 200 } } });
    expect(zle.success).toBe(false);
    expect(zle.error?.issues[0].message).toContain("muszą rosnąć");
    const rowne = DaneRegulyDotacji.safeParse({ progi: { najwyzszy: { maksDochodJednoosobowe: 100 }, podwyzszony: { maksDochodJednoosobowe: 100 } } });
    expect(rowne.success).toBe(false);
    expect(DaneRegulyDotacji.safeParse({ progi: { najwyzszy: { maksDochodWieloosobowe: 100 }, podstawowy: { maksDochodWieloosobowe: 300 } } }).success).toBe(true);
    expect(DaneRegulyDotacji.safeParse({}).success).toBe(true);
  });
});

describe("parsujDochod", () => {
  it("liczba nieujemna z najwyżej 2 miejscami po przecinku, do 1 000 000", () => {
    expect(parsujDochod("2500")).toBe(2500);
    expect(parsujDochod("2 500,50")).toBe(2500.5);
    expect(parsujDochod("1000000")).toBe(1_000_000);
    for (const zle of ["", "  ", "-1", "1e3", "12.345", "1000000.01", "0x10", "abc", "1,2,3", "Infinity"]) expect(parsujDochod(zle)).toBeNull();
  });
});

describe("regulaDlaKlienta", () => {
  it("przekazuje tylko dane potrzebne do szacunku", () => {
    const r = regulaDlaKlienta({ ...regula({}, { wersja: 4, demo: true, obowiazujeOd: d("2026-01-01") }), zatwierdzil: "nadzor@example.com" });
    expect(r).toEqual({ wersja: 4, dane: pustaRegula(), demo: true, obowiazujeOd: null, obowiazujeDo: null });
    expect(regulaDlaKlienta(null)).toBeNull();
  });
});

describe("szacunekDotacji", () => {
  it("brak reguł → null i „do weryfikacji”", () => {
    const s = szacunekDotacji(null, dane());
    expect(s.kwota).toBeNull();
    expect(s.status).toBe("do_weryfikacji");
    expect(s.powod).toMatch(/^do weryfikacji/);
  });

  it("pusta reguła (brak kwot i progów) → null i „do weryfikacji”, nawet z dochodem", () => {
    const s = szacunekDotacji(regula(), dane({ dochodNaOsobe: 50, gospodarstwo: "wieloosobowe" }));
    expect(s.kwota).toBeNull();
    expect(s.status).toBe("do_weryfikacji");
    expect(s.powod).toContain("NFOŚiGW");
  });

  it("brak kwoty dla kategorii przy znanym poziomie → „do weryfikacji”", () => {
    const s = szacunekDotacji(regula(), dane({ poziom: "podstawowy" }));
    expect(s).toMatchObject({ kwota: null, status: "do_weryfikacji", poziom: "podstawowy" });
  });

  it("bez dochodu → „do weryfikacji” (poziom zależy od dochodu)", () => {
    const s = szacunekDotacji(wypelniona("kociol-pellet"), dane());
    expect(s).toMatchObject({ kwota: null, status: "do_weryfikacji" });
  });

  it("kocioł gazowy → niekwalifikowane, niezależnie od reguły", () => {
    for (const r of [null, regula(), wypelniona("kociol-gazowy")]) {
      const s = szacunekDotacji(r, dane({ kategoria: "kociol-gazowy", poziom: "najwyzszy" }));
      expect(s.status).toBe("niekwalifikowane");
      expect(s.kwota).toBeNull();
      expect(s.powod).toMatch(/^niekwalifikowane: kotły gazowe/);
    }
  });

  it("ogrzewanie elektryczne inne niż pompa ciepła od 1.01.2027 → niekwalifikowane", () => {
    const s = szacunekDotacji(wypelniona("ogrzewanie-elektryczne"), dane({ kategoria: "ogrzewanie-elektryczne", data: PO, poziom: "najwyzszy" }));
    expect(s).toMatchObject({ status: "niekwalifikowane", kwota: null });
    expect(s.powod).toContain("1.01.2027");
  });

  it("ogrzewanie elektryczne przed 1.01.2027 – zależnie od reguły", () => {
    expect(szacunekDotacji(wypelniona("ogrzewanie-elektryczne"), dane({ kategoria: "ogrzewanie-elektryczne", poziom: "najwyzszy" }))).toMatchObject({ status: "szacunek", kwota: 3000 });
    expect(szacunekDotacji(regula(), dane({ kategoria: "ogrzewanie-elektryczne", poziom: "najwyzszy" }))).toMatchObject({ status: "do_weryfikacji", kwota: null });
  });

  it("granica 1.01.2027 liczona w czasie polskim", () => {
    const sylwester = d("2026-12-31T22:59:00Z"); // 23:59 w Polsce
    const nowyRok = d("2026-12-31T23:01:00Z"); // 00:01 1.01.2027 w Polsce
    const r = wypelniona("ogrzewanie-elektryczne");
    expect(szacunekDotacji(r, dane({ kategoria: "ogrzewanie-elektryczne", data: sylwester, poziom: "najwyzszy" })).status).toBe("szacunek");
    expect(szacunekDotacji(r, dane({ kategoria: "ogrzewanie-elektryczne", data: nowyRok, poziom: "najwyzszy" })).status).toBe("niekwalifikowane");
  });

  it("pompa ciepła po 1.01.2027 nadal liczona według reguły", () => {
    const s = szacunekDotacji(wypelniona("pompa-ciepla-powietrze-woda"), dane({ kategoria: "pompa-ciepla-powietrze-woda", data: PO, poziom: "najwyzszy" }));
    expect(s).toMatchObject({ status: "szacunek", kwota: 3000 });
  });

  it("zestaw bez montażu: domyślnie niekwalifikowany, kwalifikowany po włączeniu flagi", () => {
    expect(szacunekDotacji(wypelniona("kociol-pellet"), dane({ zMontazem: false, poziom: "najwyzszy" })).status).toBe("niekwalifikowane");
    expect(szacunekDotacji(null, dane({ zMontazem: false })).status).toBe("niekwalifikowane");
    const r = wypelniona("kociol-pellet");
    r.dane.zestawBezMontazuKwalifikowany = true;
    expect(szacunekDotacji(r, dane({ zMontazem: false, poziom: "najwyzszy" }))).toMatchObject({ status: "szacunek", kwota: 3000 });
  });

  it("poziom z dochodu i intensywność ograniczona kwotą maksymalną i kosztem", () => {
    const r = wypelniona("kociol-pellet");
    expect(szacunekDotacji(r, dane({ dochodNaOsobe: 150, gospodarstwo: "wieloosobowe", koszt: 10000 }))).toMatchObject({ poziom: "podwyzszony", kwota: 2000 });
    expect(szacunekDotacji(r, dane({ dochodNaOsobe: 150, gospodarstwo: "wieloosobowe", koszt: 1000 }))).toMatchObject({ poziom: "podwyzszony", kwota: 700 });
    expect(szacunekDotacji(r, dane({ dochodNaOsobe: 150, gospodarstwo: "jednoosobowe", koszt: 10000 }))).toMatchObject({ poziom: "najwyzszy", kwota: 3000 });
    expect(szacunekDotacji(r, dane({ dochodNaOsobe: 50, gospodarstwo: "wieloosobowe", koszt: 500 }))).toMatchObject({ poziom: "najwyzszy", kwota: 500 });
  });

  it("brak kosztu przy ustawionej intensywności % → „do weryfikacji”, nie kwota maksymalna", () => {
    const r = wypelniona("kociol-pellet");
    const s = szacunekDotacji(r, dane({ poziom: "podstawowy" }));
    expect(s).toMatchObject({ status: "do_weryfikacji", kwota: null, poziom: "podstawowy" });
    expect(s.powod).toContain("koszt zestawu nieznany");
    // Bez intensywności (tylko kwota maks.) – kwota maksymalna jest szacunkiem także bez kosztu.
    expect(szacunekDotacji(r, dane({ poziom: "najwyzszy" }))).toMatchObject({ status: "szacunek", kwota: 3000 });
  });

  it("dochód powyżej wszystkich progów → niekwalifikowane", () => {
    expect(szacunekDotacji(wypelniona("kociol-pellet"), dane({ dochodNaOsobe: 999, gospodarstwo: "wieloosobowe" })).status).toBe("niekwalifikowane");
  });

  it("brak progu dla poziomu → „do weryfikacji” (nie zgadujemy poziomu)", () => {
    const r = wypelniona("kociol-pellet");
    r.dane.progi.podwyzszony.maksDochodWieloosobowe = null;
    expect(poziomZDochodu(r.dane, 150, "wieloosobowe").poziom).toBeNull();
    expect(szacunekDotacji(r, dane({ dochodNaOsobe: 150, gospodarstwo: "wieloosobowe" })).status).toBe("do_weryfikacji");
  });

  it("wymóg listy ZUM: spoza listy → niekwalifikowane, nieznany status → do weryfikacji", () => {
    const r = wypelniona("kociol-pellet");
    r.dane.wymagaListyZum = ["kociol-pellet"];
    expect(szacunekDotacji(r, dane({ poziom: "najwyzszy", listaZum: "nie" })).status).toBe("niekwalifikowane");
    expect(szacunekDotacji(r, dane({ poziom: "najwyzszy", listaZum: "nieznane" })).status).toBe("do_weryfikacji");
    expect(szacunekDotacji(r, dane({ poziom: "najwyzszy", listaZum: "tak" })).status).toBe("szacunek");
  });

  it("wersja i oznaczenie demo przechodzą do wyniku", () => {
    const r = { ...wypelniona("kociol-pellet"), wersja: 7, demo: true };
    expect(szacunekDotacji(r, dane({ poziom: "najwyzszy" }))).toMatchObject({ wersja: 7, demo: true });
  });
});
