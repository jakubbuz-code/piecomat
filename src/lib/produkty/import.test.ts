import { describe, expect, it } from "vitest";
import { wierszEksportu, naglowkiSzablonu, normalizujNaglowek, parsujTakNie, polaProduktu, przygotujImport, przygotujImportZBajtow, szablonCsv, type KontekstImportu, type ProduktIstniejacy } from "./import";

const ZRODLO = "https://producent.example/karta.pdf";

const ctx = (produkty: Partial<ProduktIstniejacy>[] = []): KontekstImportu => ({
  kategorie: [
    { slug: "pompa-ciepla-powietrze-woda", nazwa: "Pompy", atrybuty: [{ klucz: "scop35", etykieta: "SCOP przy 35°C", typ: "tekst" }, { klucz: "glosnosc", etykieta: "Głośność", typ: "liczba" }, { klucz: "fgaz", etykieta: "F-gaz", typ: "tak_nie" }] },
    { slug: "kociol-pellet", nazwa: "Kotły pellet", atrybuty: [{ klucz: "podajnik", etykieta: "Podajnik", typ: "lista", opcje: ["ślimakowy", "tłokowy"] }] },
  ],
  producenci: ["Viessmann"],
  produkty: produkty.map((p, i) => ({ id: `p${i}`, slug: `s${i}`, ean: null, kodProducenta: null, producent: "Viessmann", model: `M${i}`, kategoria: "pompa-ciepla-powietrze-woda", demo: false, dokumenty: [], atrybuty: null, ...p })),
});

const NAGL = "producent;model;kategoria;kod_producenta;ean;moc_nominalna_kw;moc_min_kw;moc_max_kw;lista_zum;zrodlo_url;atr:scop35;atr:glosnosc;atr:fgaz";
const plik = (...wiersze: string[]) => [NAGL, ...wiersze].join("\n");

describe("import urządzeń – nagłówki i drobne parsery", () => {
  it("normalizuje nagłówki (BOM, wielkość liter, spacje) i zachowuje klucz atrybutu", () => {
    expect(normalizujNaglowek("\ufeffProducent")).toBe("producent");
    expect(normalizujNaglowek(" Moc nominalna kW ")).toBe("moc_nominalna_kw");
    expect(normalizujNaglowek("ATR: tZasMax")).toBe("atr:tZasMax");
  });
  it("tak/nie/puste", () => {
    expect(parsujTakNie("TAK")).toBe("TAK");
    expect(parsujTakNie("nie")).toBe("NIE");
    expect(parsujTakNie("")).toBe("NIEZNANE");
    expect(parsujTakNie("może")).toBeNull();
  });
});

describe("import urządzeń – walidacja wierszy", () => {
  it("poprawny nowy wiersz: liczby z przecinkiem, atrybuty, puste = null", () => {
    const r = przygotujImport(plik(`Viessmann;Vitocal 250-A 10;pompa-ciepla-powietrze-woda;Z1234;;9,5;3,1;12;tak;${ZRODLO};4,8;55;nie`), ctx());
    expect(r.bledy).toEqual([]);
    expect(r.nowe).toHaveLength(1);
    const d = r.nowe[0].dane;
    expect(d).toMatchObject({ mocNominalnaKw: 9.5, mocMinKw: 3.1, mocMaxKw: 12, listaZum: "TAK", ekoprojekt: "NIEZNANE", ean: null, sourceUrl: ZRODLO, klasaEnergetyczna: null, wagaKg: null });
    expect(d.atrybuty).toEqual({ scop35: 4.8, glosnosc: 55, fgaz: "nie" });
    expect(r.nowe[0].slug).toBe("viessmann-vitocal-250-a-10");
  });

  it("parametry bez źródła = błąd z numerem wiersza", () => {
    const r = przygotujImport(plik("Viessmann;X;pompa-ciepla-powietrze-woda;;;8;;;;;;;"), ctx());
    expect(r.nowe).toHaveLength(0);
    expect(r.bledy[0].wiersz).toBe(2);
    expect(r.bledy[0].powod).toMatch(/zrodlo_url/);
  });

  it("sam producent/model/kategoria bez parametrów nie wymaga źródła (ostrzeżenie)", () => {
    const r = przygotujImport(plik("Viessmann;X;pompa-ciepla-powietrze-woda;;;;;;;;;;"), ctx());
    expect(r.bledy).toEqual([]);
    expect(r.nowe[0].ostrzezenia.join(" ")).toMatch(/uzupełnij/);
  });

  it("niesprzeczność mocy: min ≤ nominalna ≤ maks", () => {
    const r = przygotujImport(plik(`A1;X;pompa-ciepla-powietrze-woda;;;8;9;;;${ZRODLO};;;`, `A2;Y;pompa-ciepla-powietrze-woda;;;8;;7;;${ZRODLO};;;`, `A3;Z;pompa-ciepla-powietrze-woda;;;;5;4;;${ZRODLO};;;`), ctx());
    expect(r.bledy.map((b) => b.wiersz)).toEqual([2, 3, 4]);
    expect(r.bledy[0].powod).toMatch(/minimalna większa od nominalnej/);
    expect(r.bledy[1].powod).toMatch(/nominalna większa od maksymalnej/);
    expect(r.bledy[2].powod).toMatch(/minimalna większa od maksymalnej/);
  });

  it("błędy typów: liczba, EAN, tak/nie, kategoria, atrybut spoza kategorii, lista opcji", () => {
    const r = przygotujImport(plik(
      `Viessmann;A;pompa-ciepla-powietrze-woda;;;dużo;;;;${ZRODLO};;;`,
      `Viessmann;B;pompa-ciepla-powietrze-woda;;5901234123458;;;;;${ZRODLO};;;`,
      `Viessmann;C;pompa-ciepla-powietrze-woda;;;;;;chyba;${ZRODLO};;;`,
      "Viessmann;D;nie-ma-takiej;;;;;;;;;;",
      `Viessmann;E;kociol-pellet;;;;;;;${ZRODLO};4,5;;`,
      `Viessmann;F;pompa-ciepla-powietrze-woda;;5,90123E+12;;;;;${ZRODLO};;;`,
      `Viessmann;G;pompa-ciepla-powietrze-woda;;;;;;;${ZRODLO};;głośna;`,
    ), ctx());
    expect(r.nowe).toHaveLength(0);
    const p = Object.fromEntries(r.bledy.map((b) => [b.wiersz, b.powod]));
    expect(p[2]).toMatch(/nie liczba/);
    expect(p[3]).toMatch(/Niepoprawny EAN/);
    expect(p[4]).toMatch(/lista_zum/);
    expect(p[5]).toMatch(/Nieznana kategoria/);
    expect(p[6]).toMatch(/nie należy do kategorii/);
    expect(p[7]).toMatch(/notacji naukowej/);
    expect(p[8]).toMatch(/atr:glosnosc/);
    const lista = przygotujImport(["producent;model;kategoria;zrodlo_url;atr:podajnik", `Kospel;P1;kociol-pellet;${ZRODLO};Ślimakowy`, `Kospel;P2;kociol-pellet;${ZRODLO};inny`].join("\n"), ctx());
    expect(lista.nowe[0].dane.atrybuty).toEqual({ podajnik: "ślimakowy" });
    expect(lista.bledy[0].powod).toMatch(/spoza listy/);
  });

  it("brak wymaganych kolumn = błąd pliku; nieznane kolumny raportowane", () => {
    expect(przygotujImport("producent;model\nA;B", ctx()).bladPliku).toMatch(/kategoria/);
    expect(przygotujImport("", ctx()).bladPliku).toMatch(/pusty/);
    const r = przygotujImport("producent;model;kategoria;cena\nViessmann;X;pompa-ciepla-powietrze-woda;100", ctx());
    expect(r.nieznaneKolumny).toEqual(["cena"]);
    expect(r.nowe).toHaveLength(1);
  });
});

describe("import urządzeń – dopasowanie EAN → kod producenta → slug", () => {
  const istniejace = ctx([
    { ean: "5901234123457", slug: "viessmann-stary" },
    { kodProducenta: "Z-12 34", slug: "viessmann-kod" },
    { slug: "viessmann-vitocal-10", model: "Vitocal 10" },
    { slug: "inny-z-eanem", ean: "4006381333931" },
  ]);
  it("dopasowuje po EAN (także EAN-13 vs GTIN-14), potem po kodzie (znormalizowanym), potem po slugu", () => {
    const r = przygotujImport(plik(
      "Viessmann;Nowa nazwa;pompa-ciepla-powietrze-woda;;05901234123457;;;;;;;;",
      "viessmann;Coś;pompa-ciepla-powietrze-woda;z1234;;;;;;;;;",
      "Viessmann;Vitocal 10;pompa-ciepla-powietrze-woda;;;;;;;;;;",
      "Viessmann;Zupełnie nowy;pompa-ciepla-powietrze-woda;;;;;;;;;;",
    ), istniejace);
    expect(r.bledy).toEqual([]);
    expect(r.aktualizowane.map((p) => [p.wiersz, p.slug, p.dopasowanoPo])).toEqual([[2, "viessmann-stary", "ean"], [3, "viessmann-kod", "kod_producenta"], [4, "viessmann-vitocal-10", "slug"]]);
    expect(r.nowe.map((p) => p.slug)).toEqual(["viessmann-zupelnie-nowy"]);
    expect(r.aktualizowane[1].dane.producent).toBe("Viessmann"); // bez duplikatu producenta różniącego się wielkością liter
  });
  it("EAN należący do innego produktu niż dopasowany = błąd; duplikaty w pliku = błąd", () => {
    const r = przygotujImport(plik(
      "Viessmann;Vitocal 10;pompa-ciepla-powietrze-woda;;4006381333931;;;;;;;;",
      "Viessmann;Nowy A;pompa-ciepla-powietrze-woda;;;;;;;;;;",
      "Viessmann;Nowy A;pompa-ciepla-powietrze-woda;;;;;;;;;;",
    ), istniejace);
    expect(r.bledy.map((b) => b.wiersz)).toEqual([2, 4]);
    expect(r.bledy[0].powod).toMatch(/EAN wskazuje produkt inny-z-eanem/);
    expect(r.bledy[1].powod).toMatch(/wierszu 3/);
  });
});

describe("import urządzeń – pola zapisu", () => {
  it("aktualizacja: puste pola nie kasują danych, atrybuty łączone; zawsze do weryfikacji i demo=false", () => {
    const r = przygotujImport(plik(`Viessmann;Vitocal 10;pompa-ciepla-powietrze-woda;;;9;;;;${ZRODLO};4,1;;`), ctx([{ slug: "viessmann-vitocal-10", model: "Vitocal 10" }]));
    const pola = polaProduktu(r.aktualizowane[0], { glosnosc: 50, scop35: 3.9 });
    expect(pola).toMatchObject({ mocNominalnaKw: 9, status: "DO_WERYFIKACJI", demo: false, atrybuty: { scop35: 4.1, glosnosc: 50 } });
    expect(pola).not.toHaveProperty("mocMinKw");
    expect(pola).not.toHaveProperty("listaZum");
  });
  it("produkt demo: nadpisanie w całości (puste = null), nowy produkt: null zamiast zgadywania", () => {
    const r = przygotujImport(plik(`Viessmann;Vitocal 10;pompa-ciepla-powietrze-woda;;;9;;;;${ZRODLO};;;`, "Viessmann;Nowy;pompa-ciepla-powietrze-woda;;;;;;;;;;"), ctx([{ slug: "viessmann-vitocal-10", model: "Vitocal 10", demo: true }]));
    expect(r.aktualizowane[0].nadpiszWszystko).toBe(true);
    expect(polaProduktu(r.aktualizowane[0], { glosnosc: 50 })).toMatchObject({ mocMinKw: null, listaZum: "NIEZNANE", atrybuty: { scop35: null, glosnosc: null, fgaz: null }, demo: false });
    expect(polaProduktu(r.nowe[0], null)).toMatchObject({ mocNominalnaKw: null, sourceUrl: null, ekoprojekt: "NIEZNANE", status: "DO_WERYFIKACJI" });
  });
});

describe("import urządzeń – szablon i kodowanie", () => {
  it("szablon: BOM UTF-8, średnik, kolumny atrybutów kategorii", () => {
    const k = ctx().kategorie[0];
    const s = szablonCsv(k);
    expect(s.startsWith("\ufeffproducent;model;kategoria;")).toBe(true);
    expect(s.trimEnd().endsWith("atr:scop35;atr:glosnosc;atr:fgaz")).toBe(true);
    expect(naglowkiSzablonu(null)).not.toContain("atr:scop35");
  });
  it("szablon wypełniony i zapisany przez Excel w Windows-1250 z przecinkiem jako separatorem", () => {
    const tekst = 'producent,model,kategoria,moc_nominalna_kw,zrodlo_url\r\nKospel,"Ekoterm, 12",kociol-pellet,"12,5",' + ZRODLO + "\r\n";
    const bajty = new Uint8Array([...tekst].map((c) => c.charCodeAt(0)));
    const r = przygotujImportZBajtow(bajty, ctx());
    expect(r.bledy).toEqual([]);
    expect(r.nowe[0].dane).toMatchObject({ model: "Ekoterm, 12", mocNominalnaKw: 12.5 });
    const zBom = przygotujImportZBajtow(new TextEncoder().encode(szablonCsv(ctx().kategorie[1]) + `Kospel;Żółw;kociol-pellet${";".repeat(18)};`), ctx());
    expect(zBom.bledy).toEqual([]);
    expect(zBom.nowe[0].dane.model).toBe("Żółw");
  });
});

describe("import urządzeń – eksport w formacie importu", () => {
  it("eksport → ponowny import daje te same wartości (przecinek dziesiętny, tak/nie, puste = brak danych)", () => {
    const k = ctx().kategorie[0];
    const w = wierszEksportu({
      producent: "Viessmann", model: "Vitocal; 10", kategoria: k.slug, kodProducenta: "Z1", ean: "5901234123457", mocNominalnaKw: 9.5, mocMinKw: null, mocMaxKw: 12,
      klasaEnergetyczna: "A+++", listaZum: "TAK", ekoprojekt: "NIEZNANE", wymaga3Faz: "NIE", gwarancjaLata: 5, wymiary: null, wagaKg: 110.5, zasilanie: "230 V",
      opis: "Opis \"z cudzysłowem\"", sourceUrl: ZRODLO, kartaUrl: ZRODLO, dtrUrl: null, atrybuty: { scop35: 4.8, glosnosc: 55, fgaz: "tak", stary: 1 },
    }, k);
    expect(w[naglowkiSzablonu(k).indexOf("moc_nominalna_kw")]).toBe("9,5");
    const r = przygotujImport(szablonCsv(k, [w]).replace(/^\ufeff/, ""), ctx());
    expect(r.bledy).toEqual([]);
    expect(r.nowe[0].dane).toMatchObject({ model: "Vitocal; 10", mocNominalnaKw: 9.5, mocMinKw: null, mocMaxKw: 12, listaZum: "TAK", ekoprojekt: "NIEZNANE", wymaga3Faz: "NIE", gwarancjaLata: 5, wagaKg: 110.5, opis: 'Opis "z cudzysłowem"', atrybuty: { scop35: 4.8, glosnosc: 55, fgaz: "tak" } });
    expect(r.nowe[0].dane.dokumenty).toEqual([{ rodzaj: "karta_techniczna", url: ZRODLO }]);
  });
});
