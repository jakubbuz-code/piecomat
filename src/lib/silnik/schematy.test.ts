import { describe, expect, it } from "vitest";
import { brakiDoZatwierdzenia, dopasujSchemat, elementyNaTekst, elementyZTekstu, parsujElementy, parsujSchemat, regulySchematowPokazowe, schematZFormularza, zatwierdzony } from "./schematy";

const produkt = { slug: "demotherm-pellet-16", producent: "DemoTherm", kategoria: "kociol-pellet" };

describe("schematy producentów → reguły doboru", () => {
  it("używany jest tylko schemat zatwierdzony przez nadzór", () => {
    expect(dopasujSchemat(produkt, regulySchematowPokazowe).schemat?.id).toBe("demo-s1");
    const szkic = regulySchematowPokazowe.map((r) => ({ ...r, status: "szkic" as const }));
    const d = dopasujSchemat(produkt, szkic);
    expect(d.schemat).toBeNull();
    expect(d.powod).toContain("Brak zatwierdzonego schematu");
    expect(zatwierdzony(regulySchematowPokazowe[3])).toBe(false);
  });
  it("inny producent / kategoria / model → brak schematu", () => {
    expect(dopasujSchemat({ ...produkt, producent: "Defro" }, regulySchematowPokazowe).schemat).toBeNull();
    expect(dopasujSchemat({ ...produkt, kategoria: "kociol-gazowy" }, regulySchematowPokazowe).schemat).toBeNull();
    const tylkoInny = regulySchematowPokazowe.map((r) => ({ ...r, produkty: ["inny-model"] }));
    expect(dopasujSchemat(produkt, tylkoInny).schemat).toBeNull();
  });
  it("warunek układu: zgodny / niezgodny / nieznany", () => {
    const zamk = regulySchematowPokazowe.map((r) => ({ ...r, warunki: { ...r.warunki, uklad: "zamkniety" as const } }));
    expect(dopasujSchemat(produkt, zamk, { uklad: "zamkniety" }).schemat).not.toBeNull();
    expect(dopasujSchemat(produkt, zamk, { uklad: "otwarty" }).powod).toContain("tego układu");
    expect(dopasujSchemat(produkt, zamk).uwagi.join(" ")).toContain("zamkniętego");
  });
  it("zatwierdzenie wymaga źródła (dokument + strona), kategorii i elementów", () => {
    expect(brakiDoZatwierdzenia(regulySchematowPokazowe[0])).toEqual([]);
    const b = brakiDoZatwierdzenia({ zrodlo: { dokument: " ", url: null, strona: null, data: null, licencja: "czerwony" }, kategorie: [], elementy: [] });
    expect(b).toHaveLength(4);
  });
  it("odczyt z bazy: status i licencja na małe litery, niepoprawne elementy = pusta lista", () => {
    const r = parsujSchemat({
      id: "x", nazwa: "n", producent: "P", kategorie: ["kociol-pellet"], produkty: [], warunki: null, elementy: [{ rodzaj: "bufor" }],
      zrodloDokument: "DTR", zrodloUrl: null, zrodloStrona: 3, zrodloData: new Date("2026-01-02T00:00:00Z"), licencja: "ZIELONY", status: "ZATWIERDZONY",
      zatwierdzil: "n@x", przygotowal: null, notatka: null, demo: false,
    });
    expect(r.status).toBe("zatwierdzony");
    expect(r.zrodlo.licencja).toBe("zielony");
    expect(r.zrodlo.data).toBe("2026-01-02");
    expect(r.elementy).toEqual([]);
    expect(r.warunki).toEqual({ ogrzewanie: [], uklad: null, opis: "" });
    expect(parsujElementy([{ rodzaj: "bufor", ilosc: 1, opis: "b" }])[0].pojemnoscL).toBeNull();
  });
});

describe("formularz schematu", () => {
  it("elementy z tekstu i z powrotem", () => {
    const w = elementyZTekstu("bufor; 1; bufor ciepła; 1000\nzawor; 1; zawór 4D\n\npompa; 2; pompy; ; grupa-pompowa");
    expect(w.ok).toBe(true);
    if (!w.ok) return;
    expect(w.elementy).toEqual([
      { rodzaj: "bufor", ilosc: 1, opis: "bufor ciepła", pojemnoscL: 1000, osprzet: null },
      { rodzaj: "zawor", ilosc: 1, opis: "zawór 4D", pojemnoscL: null, osprzet: null },
      { rodzaj: "pompa", ilosc: 2, opis: "pompy", pojemnoscL: null, osprzet: "grupa-pompowa" },
    ]);
    expect(elementyZTekstu(elementyNaTekst(w.elementy))).toEqual(w);
  });
  it("błędne elementy są odrzucane", () => {
    expect(elementyZTekstu("kociol; 1; x").ok).toBe(false);
    expect(elementyZTekstu("bufor; 0; x").ok).toBe(false);
    expect(elementyZTekstu("bufor; 1;").ok).toBe(false);
    expect(elementyZTekstu("bufor; 1; b; -5").ok).toBe(false);
  });
  it("walidacja pól: nazwa, producent, strona, adres; nieznane kategorie pomijane", () => {
    const baza = { nazwa: "S", producent: "P", kategorie: ["kociol-pellet", "nieznana"], ogrzewanie: ["grzejniki", "zle"], elementy: "zawor; 1; z" };
    const w = schematZFormularza({ ...baza, zrodloStrona: "12", zrodloUrl: "https://p.pl/dtr.pdf" }, ["kociol-pellet"]);
    expect(w.ok && w.dane.kategorie).toEqual(["kociol-pellet"]);
    expect(w.ok && w.dane.warunki.ogrzewanie).toEqual(["grzejniki"]);
    expect(w.ok && w.dane.zrodloStrona).toBe(12);
    expect(schematZFormularza({ ...baza, nazwa: "" }, []).ok).toBe(false);
    expect(schematZFormularza({ ...baza, zrodloStrona: "1,5" }, []).ok).toBe(false);
    expect(schematZFormularza({ ...baza, zrodloUrl: "javascript:alert(1)" }, []).ok).toBe(false);
  });
});
