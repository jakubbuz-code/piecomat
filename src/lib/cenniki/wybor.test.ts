import { describe, expect, it } from "vitest";
import {
  BRAK_CENNIKA, aktualneStawki, odchylenieProc, parsujKwote, progZKonfiguracji, przekraczaProg, wybierzStawke, zmianyStawek,
  type WierszStawki,
} from "@/lib/cenniki/wybor";

// Kwoty w testach to wartości umowne (fikstury), nie stawki rynkowe.
const d = (s: string) => new Date(s);
const w = (x: Partial<WierszStawki> & Pick<WierszStawki, "pozycja" | "kwota">): WierszStawki => ({
  instalatorId: null, woj: null, powiat: null, obowiazujeOd: d("2026-01-01"), ...x,
});
const TERAZ = d("2026-12-05");

const wiersze: WierszStawki[] = [
  w({ pozycja: "montaz", kwota: 100, woj: "małopolskie" }),
  w({ pozycja: "montaz", kwota: 110, woj: "małopolskie", powiat: "nowotarski" }),
  w({ pozycja: "montaz", kwota: 90, instalatorId: "i1" }),
  w({ pozycja: "montaz", kwota: 95, instalatorId: "i1", woj: "małopolskie" }),
  w({ pozycja: "montaz", kwota: 97, instalatorId: "i1", woj: "małopolskie", powiat: "wielicki" }),
];
const zapytaj = (woj: string, powiat: string, instalatorId?: string | null, lista = wiersze) =>
  wybierzStawke(lista, { pozycja: "montaz", woj, powiat, instalatorId, nazwaInstalatora: "Firma X", teraz: TERAZ });

describe("wybór stawki – kolejność cenników", () => {
  it("1. stawka instalatora dla powiatu", () => {
    expect(zapytaj("małopolskie", "wielicki", "i1")).toMatchObject({ kwota: 97, poziom: "instalator-powiat", czyj: "cennik instalatora Firma X" });
  });
  it("2. stawka instalatora dla województwa", () => {
    expect(zapytaj("małopolskie", "Kraków", "i1")).toMatchObject({ kwota: 95, poziom: "instalator-wojewodztwo" });
  });
  it("3. ogólna stawka instalatora poza jego województwami", () => {
    expect(zapytaj("mazowieckie", "Warszawa", "i1")).toMatchObject({ kwota: 90, poziom: "instalator-ogolna" });
  });
  it("4. regionalny – powiat nadpisuje województwo", () => {
    expect(zapytaj("małopolskie", "nowotarski", null)).toMatchObject({ kwota: 110, poziom: "regionalny-powiat", czyj: "cennik regionalny (powiat nowotarski)" });
  });
  it("5. regionalny dla województwa", () => {
    expect(zapytaj("małopolskie", "Kraków", "i2")).toMatchObject({ kwota: 100, poziom: "regionalny-wojewodztwo", czyj: "cennik regionalny (małopolskie)" });
  });
  it("brak wartości → null i „wycena po kontakcie”, nigdy liczba", () => {
    const r = zapytaj("podlaskie", "białostocki", null);
    expect(r).toMatchObject({ kwota: null, poziom: "brak", czyj: BRAK_CENNIKA });
    expect(r.czyj).toContain("wycena po kontakcie");
    expect(wybierzStawke([], { pozycja: "montaz", woj: "", powiat: "" }).kwota).toBeNull();
  });
  it("bez lokalizacji nie używa stawek regionalnych ani wojewódzkich", () => {
    expect(zapytaj("", "", null).kwota).toBeNull();
    expect(zapytaj("", "", "i1")).toMatchObject({ kwota: 90, poziom: "instalator-ogolna" });
  });
  it("powiat o tej samej nazwie w innym województwie nie pasuje", () => {
    expect(zapytaj("śląskie", "nowotarski", null).kwota).toBeNull();
  });
  it("porównanie nazw bez rozróżniania wielkości liter", () => {
    expect(zapytaj("Małopolskie", "Nowotarski", null).kwota).toBe(110);
  });
  it("stawka innego instalatora nie jest używana", () => {
    expect(zapytaj("małopolskie", "wielicki", "i9").kwota).toBe(100);
  });
  it("wiersz z kwotą null pomijany – przejście do kolejnego poziomu", () => {
    const lista = [w({ pozycja: "montaz", kwota: null, woj: "małopolskie", powiat: "nowotarski" }), w({ pozycja: "montaz", kwota: 100, woj: "małopolskie" })];
    expect(zapytaj("małopolskie", "nowotarski", null, lista)).toMatchObject({ kwota: 100, poziom: "regionalny-wojewodztwo" });
  });
});

describe("historia stawek", () => {
  it("obowiązuje najnowszy wiersz dla klucza", () => {
    const lista = [w({ pozycja: "montaz", kwota: 100, woj: "małopolskie", obowiazujeOd: d("2026-01-01") }), w({ pozycja: "montaz", kwota: 120, woj: "małopolskie", obowiazujeOd: d("2026-06-01") })];
    expect(zapytaj("małopolskie", "Kraków", null, lista).kwota).toBe(120);
    expect(zapytaj("małopolskie", "Kraków", null, [...lista].reverse()).kwota).toBe(120);
  });
  it("null w nowszym wierszu unieważnia starszy (usunięcie stawki)", () => {
    const lista = [w({ pozycja: "montaz", kwota: 100, woj: "małopolskie", obowiazujeOd: d("2026-01-01") }), w({ pozycja: "montaz", kwota: null, woj: "małopolskie", obowiazujeOd: d("2026-06-01") })];
    expect(zapytaj("małopolskie", "Kraków", null, lista)).toMatchObject({ kwota: null, czyj: BRAK_CENNIKA });
  });
  it("usunięta stawka instalatora → cennik regionalny", () => {
    const lista = [
      w({ pozycja: "montaz", kwota: 100, woj: "małopolskie" }),
      w({ pozycja: "montaz", kwota: 95, instalatorId: "i1", woj: "małopolskie", obowiazujeOd: d("2026-01-01") }),
      w({ pozycja: "montaz", kwota: null, instalatorId: "i1", woj: "małopolskie", obowiazujeOd: d("2026-02-01") }),
    ];
    expect(zapytaj("małopolskie", "Kraków", "i1", lista)).toMatchObject({ kwota: 100, poziom: "regionalny-wojewodztwo" });
  });
  it("wiersz z przyszłą datą jeszcze nie obowiązuje", () => {
    const lista = [w({ pozycja: "montaz", kwota: 100, woj: "małopolskie" }), w({ pozycja: "montaz", kwota: 150, woj: "małopolskie", obowiazujeOd: d("2027-01-01") })];
    expect(zapytaj("małopolskie", "Kraków", null, lista).kwota).toBe(100);
  });
  it("remis obowiazujeOd rozstrzyga nr (kolejność zapisu), niezależnie od kolejności w tablicy", () => {
    const starszy = w({ id: "b", pozycja: "montaz", kwota: 100, woj: "małopolskie", obowiazujeOd: d("2026-06-01"), nr: 7 });
    const nowszy = w({ id: "a", pozycja: "montaz", kwota: 120, woj: "małopolskie", obowiazujeOd: d("2026-06-01"), nr: 8 });
    expect(aktualneStawki([starszy, nowszy], TERAZ).map((x) => x.id)).toEqual(["a"]);
    expect(aktualneStawki([nowszy, starszy], TERAZ).map((x) => x.id)).toEqual(["a"]);
    expect(wybierzStawke([nowszy, starszy], { pozycja: "montaz", woj: "małopolskie", powiat: null, teraz: TERAZ }).kwota).toBe(120);
  });
  it("remis obowiazujeOd: usunięcie (null) z większym nr unieważnia stawkę", () => {
    const stawka = w({ pozycja: "montaz", kwota: 100, woj: "małopolskie", obowiazujeOd: d("2026-06-01"), nr: 2 });
    const usuniecie = w({ pozycja: "montaz", kwota: null, woj: "małopolskie", obowiazujeOd: d("2026-06-01"), nr: 3 });
    expect(wybierzStawke([usuniecie, stawka], { pozycja: "montaz", woj: "małopolskie", powiat: null, teraz: TERAZ }).czyj).toBe(BRAK_CENNIKA);
  });
  it("późniejsza obowiazujeOd wygrywa mimo mniejszego nr", () => {
    const a = w({ id: "a", pozycja: "montaz", kwota: 100, woj: "x", obowiazujeOd: d("2026-07-01"), nr: 1 });
    const b = w({ id: "b", pozycja: "montaz", kwota: 120, woj: "x", obowiazujeOd: d("2026-06-01"), nr: 9 });
    expect(aktualneStawki([b, a], TERAZ).map((x) => x.id)).toEqual(["a"]);
  });
  it("aktualneStawki zwraca jeden wiersz na klucz", () => {
    const lista = [w({ pozycja: "a", kwota: 1, woj: "x" }), w({ pozycja: "a", kwota: 2, woj: "X", obowiazujeOd: d("2026-03-01") }), w({ pozycja: "b", kwota: 3, woj: "x" })];
    expect(aktualneStawki(lista, TERAZ).map((x) => x.kwota).sort()).toEqual([2, 3]);
  });
});

describe("odchylenia i próg", () => {
  it("odchylenie w procentach", () => {
    expect(odchylenieProc(120, 100)).toBe(20);
    expect(odchylenieProc(80, 100)).toBe(-20);
  });
  it("brak stawki regionalnej → brak odchylenia", () => {
    expect(odchylenieProc(120, null)).toBeNull();
    expect(odchylenieProc(null, 100)).toBeNull();
    expect(odchylenieProc(120, 0)).toBeNull();
  });
  it("próg null = funkcja wyłączona", () => {
    expect(przekraczaProg(500, null)).toBe(false);
    expect(przekraczaProg(30, 25)).toBe(true);
    expect(przekraczaProg(-30, 25)).toBe(true);
    expect(przekraczaProg(25, 25)).toBe(false);
  });
  it("próg z konfiguracji: tylko dodatnia liczba, inaczej null", () => {
    expect(progZKonfiguracji(null)).toBeNull();
    expect(progZKonfiguracji(undefined)).toBeNull();
    expect(progZKonfiguracji({ proc: null })).toBeNull();
    expect(progZKonfiguracji("20")).toBeNull();
    expect(progZKonfiguracji({ proc: 15 })).toBe(15);
    expect(progZKonfiguracji(0)).toBeNull();
  });
});

describe("formularz stawek", () => {
  it("parsuje kwoty, puste pole = brak stawki", () => {
    expect(parsujKwote("")).toEqual({ ok: true, kwota: null });
    expect(parsujKwote("1 200,50")).toEqual({ ok: true, kwota: 1200.5 });
    expect(parsujKwote("-5").ok).toBe(false);
    expect(parsujKwote("abc").ok).toBe(false);
    expect(parsujKwote("1,234").ok).toBe(false);
  });
  it("odrzuca zero z komunikatem i kwoty powyżej 1 000 000 zł", () => {
    expect(parsujKwote("0")).toEqual({ ok: false, blad: "Podaj kwotę większą od zera albo zostaw puste" });
    expect(parsujKwote("0,00")).toEqual({ ok: false, blad: "Podaj kwotę większą od zera albo zostaw puste" });
    expect(parsujKwote("0,01")).toEqual({ ok: true, kwota: 0.01 });
    expect(parsujKwote("1 000 000")).toEqual({ ok: true, kwota: 1_000_000 });
    expect(parsujKwote("1000000,01").ok).toBe(false);
  });
  it("zero w formularzu przerywa zapis stawek", () => {
    expect(zmianyStawek({ a: 100 }, { a: "0" })).toEqual({ ok: false, blad: "Podaj kwotę większą od zera albo zostaw puste" });
  });
  it("zwraca tylko zmiany; wyczyszczenie pola = usunięcie (null)", () => {
    const r = zmianyStawek({ a: 100, b: 50, c: null }, { a: "100", b: "", c: "", d: "70" });
    expect(r).toEqual({ ok: true, zmiany: [{ pozycjaId: "b", przed: 50, po: null }, { pozycjaId: "d", przed: null, po: 70 }] });
  });
  it("błędna kwota przerywa zapis", () => {
    expect(zmianyStawek({}, { a: "x" }).ok).toBe(false);
  });
});
