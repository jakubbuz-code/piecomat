import { describe, expect, it } from "vitest";
import { dopasujModel, listaKontrolna, liczbaZPola, POZYCJE_ZAKRESU, type DaneOferty, type ProduktKatalogu } from "./lista";

const produkty: ProduktKatalogu[] = [
  { slug: "aero-8", producent: "Aerotherm", model: "AW 8", kategoria: "pompa-ciepla", mocKw: 8, zakresMocy: null, listaZum: "tak", cenaBrutto: 20000, zrodloCeny: "rynkowa+5%", demo: true },
  { slug: "aero-12", producent: "Aerotherm", model: "AW 12", kategoria: "pompa-ciepla", mocKw: 12, zakresMocy: null, listaZum: "nieznane", cenaBrutto: null, zrodloCeny: null, demo: false },
  { slug: "pel-15", producent: "Pelkot", model: "P 15", kategoria: "kociol-pellet", mocKw: 15, zakresMocy: null, listaZum: "nie", cenaBrutto: null, zrodloCeny: null, demo: false },
];
const wszystko = POZYCJE_ZAKRESU.map((p) => p.id);
const baza: DaneOferty = { rodzaj: "pompa", model: "Aerotherm AW 8", mocKw: 8, opis: "Moc z audytu energetycznego", cenaBrutto: 35000, zakres: wszystko, mocZDoboru: null };
const punkt = (l: ReturnType<typeof listaKontrolna>, id: string) => l.find((p) => p.id === id);

describe("dopasowanie modelu", () => {
  it("rozpoznaje model z producentem i bez, nie zgaduje przy niejednoznaczności", () => {
    expect(dopasujModel("Pompa Aerotherm AW 8 kW", produkty)?.slug).toBe("aero-8");
    expect(dopasujModel("aw 12", produkty)?.slug).toBe("aero-12");
    expect(dopasujModel("Pompa XYZ 8", produkty)).toBeNull();
    expect(dopasujModel("", produkty)).toBeNull();
  });
});

describe("lista kontrolna oferty", () => {
  it("kompletna oferta: moc z metodą, ZUM z bazy, cena tylko jako informacja (dane demo oznaczone)", () => {
    const l = listaKontrolna(baza, produkty);
    expect(punkt(l, "moc")?.status).toBe("ok");
    expect(punkt(l, "zum")?.status).toBe("ok");
    expect(punkt(l, "zum")?.link?.href).toMatch(/lista-zum/);
    expect(punkt(l, "cena")?.status).toBe("info");
    expect(punkt(l, "cena")?.demo).toBe(true);
    expect(punkt(l, "zakres")?.status).toBe("ok");
  });
  it("brak mocy, modelu i ceny → punkty „brak” z pytaniami do instalatora", () => {
    const l = listaKontrolna({ ...baza, model: "", mocKw: null, cenaBrutto: null, zakres: [] }, produkty);
    expect(punkt(l, "moc")?.status).toBe("brak");
    expect(punkt(l, "model")?.status).toBe("brak");
    expect(punkt(l, "cena")?.status).toBe("brak");
    expect(l.filter((p) => p.id.startsWith("zakres-")).every((p) => p.pytanie)).toBe(true);
  });
  it("moc bez metody i poza przedziałem z doboru → uwaga", () => {
    const l = listaKontrolna({ ...baza, opis: "", mocKw: 12, mocZDoboru: [6, 9] }, produkty);
    expect(punkt(l, "moc")?.status).toBe("uwaga");
    expect(punkt(l, "moc-dobor")?.status).toBe("uwaga");
    expect(punkt(l, "moc-model")?.status).toBe("uwaga");
  });
  it("model spoza bazy: ZUM i cena „do weryfikacji” – bez wymyślonych kwot", () => {
    const l = listaKontrolna({ ...baza, model: "Nieznana 9000" }, produkty);
    expect(punkt(l, "model")?.status).toBe("do_weryfikacji");
    expect(punkt(l, "cena")?.status).toBe("do_weryfikacji");
    expect(punkt(l, "cena")?.opis).not.toMatch(/\d{3}/);
  });
  it("model bez ceny w bazie → cena do weryfikacji; ZUM nieznany → do weryfikacji", () => {
    const l = listaKontrolna({ ...baza, model: "Aerotherm AW 12", mocKw: 12 }, produkty);
    expect(punkt(l, "zum")?.status).toBe("do_weryfikacji");
    expect(punkt(l, "cena")?.status).toBe("do_weryfikacji");
  });
  it("cena niższa niż samo urządzenie → uwaga", () => {
    expect(punkt(listaKontrolna({ ...baza, cenaBrutto: 15000 }, produkty), "cena")?.status).toBe("uwaga");
  });
  it("kocioł: pytanie o komin, model spoza ZUM → uwaga; zaliczka i obietnica dotacji", () => {
    const l = listaKontrolna({ ...baza, rodzaj: "kociol-pellet", model: "Pelkot P 15", mocKw: 15, zakres: [], opis: "dotacja Czyste Powietrze, zaliczka 50%" }, produkty);
    expect(punkt(l, "zum")?.status).toBe("uwaga");
    expect(punkt(l, "zakres-komin")).toBeTruthy();
    expect(punkt(l, "zakres-elektryka")).toBeUndefined();
    expect(punkt(l, "zaliczka")?.status).toBe("uwaga");
    expect(punkt(l, "dotacja")).toBeTruthy();
  });
  it("kocioł gazowy: informacja o braku na liście kosztów programu", () => {
    expect(punkt(listaKontrolna({ ...baza, rodzaj: "kociol-gazowy", model: "" }, produkty), "gaz")?.link?.href).toMatch(/czystepowietrze\.gov\.pl/);
  });
});

describe("liczby z formularza", () => {
  it("przyjmuje polski zapis i odrzuca śmieci", () => {
    expect(liczbaZPola("8,5", 100)).toBe(8.5);
    expect(liczbaZPola("12 600 zł", 1e7)).toBe(12600);
    expect(liczbaZPola("abc", 100)).toBeNull();
    expect(liczbaZPola("0", 100)).toBeNull();
    expect(liczbaZPola("500", 100)).toBeNull();
  });
});
