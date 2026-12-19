import { describe, expect, it } from "vitest";
import { dataZPola, daneRegulyZFormularza, liczbaZPola, okresZPol, trescZFormularza } from "@/lib/dotacje/formularz";
import { pustaRegula } from "@/lib/dotacje/reguly";
import { pustaTresc } from "@/lib/antysmog/reguly";

const kat = [{ slug: "kociol-pellet", nazwa: "Kotły na pellet" }, { slug: "pompa-ciepla-powietrze-woda", nazwa: "Pompy" }];

describe("formularze reguł", () => {
  it("pusty formularz reguły dotacji = pusta reguła (null, nie 0)", () => {
    const w = daneRegulyZFormularza({}, kat);
    expect(w).toEqual({ ok: true, wartosc: pustaRegula() });
  });

  it("wpisane wartości trafiają do struktury (wartości umowne)", () => {
    const w = daneRegulyZFormularza({ prog_najwyzszy_w: "1 234,5", kwota_kociol_pellet_podstawowy: "10", proc_kociol_pellet_podstawowy: "40", "zum_kociol-pellet": "on", bezMontazu: "on" }, kat);
    expect(w.ok).toBe(true);
    if (!w.ok) return;
    expect(w.wartosc.progi.najwyzszy.maksDochodWieloosobowe).toBe(1234.5);
    expect(w.wartosc.progi.najwyzszy.maksDochodJednoosobowe).toBeNull();
    expect(w.wartosc.wymagaListyZum).toEqual(["kociol-pellet"]);
    expect(w.wartosc.zestawBezMontazuKwalifikowany).toBe(true);
    // klucz pola z myślnikami w slugu
    const w2 = daneRegulyZFormularza({ "kwota_kociol-pellet_podstawowy": "10" }, kat);
    expect(w2.ok && w2.wartosc.kwoty["kociol-pellet"].podstawowy.kwotaMax).toBe(10);
    expect(w2.ok && w2.wartosc.kwoty["kociol-pellet"].najwyzszy.kwotaMax).toBeNull();
  });

  it("odrzuca błędne liczby, procent > 100 i zły adres źródła", () => {
    expect(daneRegulyZFormularza({ prog_podstawowy_w: "abc" }, kat).ok).toBe(false);
    expect(daneRegulyZFormularza({ "proc_kociol-pellet_podstawowy": "120" }, kat).ok).toBe(false);
    expect(daneRegulyZFormularza({ zrodloUrl: "javascript:alert(1)" }, kat).ok).toBe(false);
    expect(liczbaZPola("-5", { max: 10, etykieta: "x" }).ok).toBe(false);
    expect(liczbaZPola("0", { max: 10, etykieta: "x" })).toEqual({ ok: true, wartosc: 0 });
  });

  it("daty: północ w Polsce, „do” po „od”", () => {
    const d = dataZPola("2027-01-01", "x");
    expect(d.ok && d.wartosc?.toISOString()).toBe("2026-12-31T23:00:00.000Z");
    const lato = dataZPola("2027-07-01", "x");
    expect(lato.ok && lato.wartosc?.toISOString()).toBe("2027-06-30T22:00:00.000Z");
    expect(okresZPol({ obowiazujeOd: "2027-01-01", obowiazujeDo: "2026-01-01" }).ok).toBe(false);
    expect(okresZPol({}).ok).toBe(true);
  });

  it("pusty formularz reguły antysmogowej = pusta treść; zaznaczenia trafiają do treści", () => {
    expect(trescZFormularza({}, kat)).toEqual({ ok: true, wartosc: pustaTresc() });
    const w = trescZFormularza({ "kat_kociol-pellet": "on", paliwo_drewno: "on", ekoprojekt: "tak", zrodloUrl: "https://example.org/uchwala" }, kat);
    expect(w.ok && w.wartosc).toMatchObject({ zakazaneKategorie: ["kociol-pellet"], zakazanePaliwa: ["drewno"], wymagaEkoprojektu: true });
    expect(trescZFormularza({ zrodloUrl: "ftp://x" }, kat).ok).toBe(false);
  });
  it("odrzuca nieistniejące daty (np. 31 lutego), przyjmuje 29 lutego w roku przestępnym", () => {
    expect(dataZPola("2027-02-31", "Od").ok).toBe(false);
    expect(dataZPola("2027-02-29", "Od").ok).toBe(false);
    expect(dataZPola("2027-13-01", "Od").ok).toBe(false);
    expect(dataZPola("2027-04-31", "Od").ok).toBe(false);
    expect(dataZPola("2028-02-29", "Od").ok).toBe(true);
    expect(okresZPol({ obowiazujeOd: "2027-02-31" })).toMatchObject({ ok: false });
  });

  it("progi malejące wraz z poziomem → czytelny błąd formularza", () => {
    const w = daneRegulyZFormularza({ prog_najwyzszy_w: "500", prog_podstawowy_w: "400" }, []);
    expect(w.ok).toBe(false);
    if (!w.ok) expect(w.blad).toMatch(/Progi dochodowe .* muszą rosnąć/);
  });
});
