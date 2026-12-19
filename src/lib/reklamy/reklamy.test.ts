import { describe, expect, it } from "vitest";
import { kampaniaAktywna, pasujeDoKontekstu, wybierzKampanie, type KampaniaDoWyboru } from "./wybor";
import { decyzjaKampanii, moznaEdytowac } from "./przejscia";
import { kampaniaZFormularza, sprawdzLink, zakresKampanii } from "./walidacja";
import { dzienLicznika } from "./baza";
import { LISTA_SLOTOW, SLOTY } from "./sloty";
import { ciasteczkoZNaglowka, moznaMierzyc, odczytajZgody, zapiszZgody } from "@/lib/zgodyCookies";

const teraz = new Date("2026-12-07T12:00:00Z");
const k = (z: Partial<KampaniaDoWyboru> = {}): KampaniaDoWyboru => ({
  id: "k1", slot: "wynik-partner", status: "ZAAKCEPTOWANA", od: new Date("2026-12-01T00:00:00Z"), do: new Date("2026-12-31T23:59:59Z"),
  kategorie: [], wojewodztwa: [], limitWyswietlen: null, wyswietlenia: 0, maKreacje: true, ...z,
});

describe("reklamy – wybór kampanii do slotu", () => {
  it("tylko zaakceptowana, w terminie, z kreacją i poniżej limitu", () => {
    expect(kampaniaAktywna(k(), teraz)).toBe(true);
    for (const s of ["SZKIC", "DO_AKCEPTACJI", "ODRZUCONA", "WSTRZYMANA", "ZAKONCZONA"]) expect(kampaniaAktywna(k({ status: s }), teraz)).toBe(false);
    expect(kampaniaAktywna(k({ maKreacje: false }), teraz)).toBe(false);
    expect(kampaniaAktywna(k({ od: new Date("2026-12-08T00:00:00Z") }), teraz)).toBe(false);
    expect(kampaniaAktywna(k({ do: new Date("2026-12-06T23:59:59Z") }), teraz)).toBe(false);
    expect(kampaniaAktywna(k({ limitWyswietlen: 100, wyswietlenia: 100 }), teraz)).toBe(false);
    expect(kampaniaAktywna(k({ limitWyswietlen: 100, wyswietlenia: 99 }), teraz)).toBe(true);
  });
  it("targetowanie kontekstowe: pusta lista = wszędzie; lista bez znanego kontekstu = nie", () => {
    expect(pasujeDoKontekstu(k(), {})).toBe(true);
    expect(pasujeDoKontekstu(k({ kategorie: ["kociol-pellet"] }), { kategoria: "kociol-pellet" })).toBe(true);
    expect(pasujeDoKontekstu(k({ kategorie: ["kociol-pellet"] }), { kategoria: "kociol-gazowy" })).toBe(false);
    expect(pasujeDoKontekstu(k({ kategorie: ["kociol-pellet"] }), {})).toBe(false);
    expect(pasujeDoKontekstu(k({ wojewodztwa: ["małopolskie"] }), { wojewodztwo: "małopolskie" })).toBe(true);
    expect(pasujeDoKontekstu(k({ wojewodztwa: ["małopolskie"] }), { wojewodztwo: "śląskie" })).toBe(false);
  });
  it("slot bez pasującej kampanii = null (niewidoczny); inny slot się nie miesza", () => {
    expect(wybierzKampanie([], "wynik-partner", {}, teraz)).toBeNull();
    expect(wybierzKampanie([k({ slot: "kategoria-baner" })], "wynik-partner", {}, teraz)).toBeNull();
  });
  it("rotacja zależy tylko od czasu – ta sama dla każdego użytkownika", () => {
    const lista = [k({ id: "b" }), k({ id: "a" })];
    const w1 = wybierzKampanie(lista, "wynik-partner", {}, teraz);
    const w2 = wybierzKampanie(lista, "wynik-partner", {}, new Date(teraz.getTime() + 60_000));
    expect(w1?.id).not.toBe(w2?.id);
    expect(wybierzKampanie([...lista].reverse(), "wynik-partner", {}, teraz)?.id).toBe(w1?.id);
  });
});

describe("reklamy – statusy kampanii i akceptacja nadzoru", () => {
  it("ścieżka: szkic → do akceptacji → zaakceptowana → wstrzymana → do akceptacji", () => {
    expect(decyzjaKampanii("SZKIC", "zglos", { maKreacje: true })).toEqual({ ok: true, na: "DO_AKCEPTACJI" });
    expect(decyzjaKampanii("DO_AKCEPTACJI", "akceptuj", { maKreacje: true })).toEqual({ ok: true, na: "ZAAKCEPTOWANA" });
    expect(decyzjaKampanii("ZAAKCEPTOWANA", "wstrzymaj", { maKreacje: true })).toEqual({ ok: true, na: "WSTRZYMANA" });
    expect(decyzjaKampanii("WSTRZYMANA", "wznow", { maKreacje: true })).toEqual({ ok: true, na: "DO_AKCEPTACJI" });
  });
  it("bez kreacji nie da się zgłosić ani zaakceptować; odrzucenie wymaga powodu; nie da się zaakceptować szkicu", () => {
    expect(decyzjaKampanii("SZKIC", "zglos", { maKreacje: false }).ok).toBe(false);
    expect(decyzjaKampanii("DO_AKCEPTACJI", "akceptuj", { maKreacje: false }).ok).toBe(false);
    expect(decyzjaKampanii("DO_AKCEPTACJI", "odrzuc", { maKreacje: true, powod: "" }).ok).toBe(false);
    expect(decyzjaKampanii("DO_AKCEPTACJI", "odrzuc", { maKreacje: true, powod: "Brak oznaczenia" })).toEqual({ ok: true, na: "ODRZUCONA" });
    expect(decyzjaKampanii("SZKIC", "akceptuj", { maKreacje: true }).ok).toBe(false);
  });
  it("edycja tylko w szkicu i po odrzuceniu", () => {
    expect(moznaEdytowac("SZKIC")).toBe(true);
    expect(moznaEdytowac("ODRZUCONA")).toBe(true);
    expect(moznaEdytowac("ZAAKCEPTOWANA")).toBe(false);
    expect(moznaEdytowac("DO_AKCEPTACJI")).toBe(false);
  });
});

describe("reklamy – walidacja formularza kampanii", () => {
  const formularz = (z: Record<string, string | string[]> = {}) => {
    const f = new FormData();
    const pola: Record<string, string | string[]> = { nazwa: "Kampania testowa", reklamodawca: "Firma", reklamodawcaNip: "", reklamodawcaAdres: "", reklamodawcaEmail: "", slot: "wynik-partner", od: "2026-12-01", do: "2026-12-31", tytul: "Tytuł", tekst: "", link: "https://example.com/a", tekstAlternatywny: "", limitWyswietlen: "", cena: "", ...z };
    for (const [k, v] of Object.entries(pola)) for (const x of Array.isArray(v) ? v : [v]) f.append(k, x);
    return f;
  };
  it("pusta cena = do ustalenia (null), żadnej kwoty domyślnej", () => {
    const w = kampaniaZFormularza(formularz());
    expect(w.success && w.data.cena).toBeNull();
    expect(w.success && w.data.limitWyswietlen).toBeNull();
  });
  it("cena wpisana w złotych → grosze", () => {
    const w = kampaniaZFormularza(formularz({ cena: "1234,50" }));
    expect(w.success && w.data.cena).toBe(123450);
  });
  it("odrzuca: link http, javascript:, z loginem; nieznany slot, kategorię i województwo; odwrócone daty; zły NIP", () => {
    for (const link of ["http://example.com", "javascript:alert(1)", "https://u:p@example.com"]) expect(kampaniaZFormularza(formularz({ link })).success).toBe(false);
    expect(kampaniaZFormularza(formularz({ slot: "naglowek" })).success).toBe(false);
    expect(kampaniaZFormularza(formularz({ kategorie: ["nie-ma"] })).success).toBe(false);
    expect(kampaniaZFormularza(formularz({ wojewodztwa: ["mazowsze"] })).success).toBe(false);
    expect(kampaniaZFormularza(formularz({ od: "2026-12-31", do: "2026-12-01" })).success).toBe(false);
    expect(kampaniaZFormularza(formularz({ reklamodawcaNip: "1234567890" })).success).toBe(false);
    expect(kampaniaZFormularza(formularz({ cena: "-5" })).success).toBe(false);
    expect(sprawdzLink("https://example.com/x")).toBeNull();
  });
});

describe("reklamy – granice dni w czasie polskim (Europe/Warsaw)", () => {
  it("kampania zimą (UTC+1) i latem (UTC+2): od północy do końca dnia czasu polskiego", () => {
    expect(zakresKampanii("2026-12-01", "2026-12-31")).toEqual({ od: new Date("2026-11-30T23:00:00Z"), do: new Date("2026-12-31T22:59:59Z") });
    expect(zakresKampanii("2026-07-01", "2026-07-31")).toEqual({ od: new Date("2026-06-30T22:00:00Z"), do: new Date("2026-07-31T21:59:59Z") });
    // Zmiana czasu w trakcie kampanii (ostatnia niedziela marca 2026 = 29.03).
    expect(zakresKampanii("2026-03-29", "2026-03-29")).toEqual({ od: new Date("2026-03-28T23:00:00Z"), do: new Date("2026-03-29T21:59:59Z") });
  });

  it("licznik dzienny według daty polskiej", () => {
    expect(dzienLicznika(new Date("2026-12-06T23:30:00Z"))).toEqual(new Date("2026-12-07T00:00:00Z"));
    expect(dzienLicznika(new Date("2026-07-06T21:59:00Z"))).toEqual(new Date("2026-07-06T00:00:00Z"));
    expect(dzienLicznika(new Date("2026-07-06T22:00:00Z"))).toEqual(new Date("2026-07-07T00:00:00Z"));
  });
});

describe("reklamy – sloty", () => {
  it("co najmniej 3 sloty osadzone na stronie, każdy z oznaczeniem Reklama/Partner i rozmiarem", () => {
    expect(LISTA_SLOTOW.filter((s) => s.osadzony).length).toBeGreaterThanOrEqual(3);
    for (const s of LISTA_SLOTOW) {
      expect(["Reklama", "Partner"]).toContain(s.oznaczenie);
      expect(s.szerokosc).toBeGreaterThan(0);
      expect(s.wysokosc).toBeGreaterThan(0);
    }
    expect(SLOTY["wynik-partner"].oznaczenie).toBe("Partner");
  });
});

describe("zgody cookies", () => {
  it("domyślnie brak zgód; pomiar tylko po zgodzie statystycznej", () => {
    expect(moznaMierzyc(null)).toBe(false);
    expect(moznaMierzyc("cokolwiek")).toBe(false);
    expect(moznaMierzyc(zapiszZgody({ statystyczne: false, marketingowe: true }))).toBe(false);
    expect(moznaMierzyc(zapiszZgody({ statystyczne: true, marketingowe: false }))).toBe(true);
    expect(odczytajZgody("v2.s1.m1")).toBeNull();
  });
  it("odczyt z nagłówka Cookie", () => {
    expect(ciasteczkoZNaglowka("a=1; pcm_cookies=v1.s1.m0; b=2")).toBe("v1.s1.m0");
    expect(ciasteczkoZNaglowka(null)).toBeNull();
  });
});
