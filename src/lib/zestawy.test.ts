import { describe, expect, it } from "vitest";
import { daneZestawuZZapytania, niezgodnoscNarzuconego, OSTRZEZENIE_NIEDOZWOLONY, trzyWersje, wybierzUrzadzenie, zbudujZestaw as zbuduj, regulaDla, dobierzOsprzet, wymaganaPojemnosc, zMontazemOd } from "@/lib/zestawy";
import { regulySchematowPokazowe as schematy, type RegulaSchematu } from "@/lib/silnik/schematy";
import type { Produkt } from "@/lib/typy";
import { DaneRegulyDotacji, type RegulaDotacjiWiersz } from "@/lib/dotacje/reguly";
import { produkty } from "@/lib/demo/katalog";
import type { WierszStawki } from "@/lib/cenniki/wybor";

// Fikstura: wiersze jak z bazy (wartości pokazowe z seeda, demo = true).
const od = new Date("2026-01-01");
const reg = (pozycja: string, kwota: number): WierszStawki => ({ pozycja, kwota, instalatorId: null, woj: "małopolskie", powiat: null, obowiazujeOd: od, demo: true });
// Schematy pokazowe (demo) – jak z seeda.
const zbudujZestaw = (a: Omit<Parameters<typeof zbuduj>[0], "schematy"> & { schematy?: RegulaSchematu[] }) => zbuduj({ schematy, ...a });
const stawki: WierszStawki[] = [reg("demontaz", 900), reg("montaz_kociol", 2800), reg("montaz_pc", 5500), reg("montaz_gaz", 2400), reg("przylaczenie", 1200), reg("uruchomienie", 600), reg("wklad", 1800)];

describe("zestawy", () => {
  it("elementy kominowe „musi” trafiają do BOM automatycznie", () => {
    const z = zbudujZestaw({ kategoria: "kociol-pellet", mocKw: 14, klasa: "srednia", woj: "małopolskie", powiat: "Kraków", komin: "bez_wkladu", stawki })!;
    expect(z.bom.some((b) => b.rodzaj === "komin" && b.nazwa.includes("Wkład"))).toBe(true);
    expect(z.zalecenia.some((b) => b.nazwa.includes("Regulator"))).toBe(true);
  });
  it("komin z wkładem → bez wkładu w BOM", () => {
    const z = zbudujZestaw({ kategoria: "kociol-pellet", mocKw: 14, klasa: "srednia", woj: "małopolskie", powiat: "Kraków", komin: "z_wkladem", stawki })!;
    expect(z.bom.some((b) => b.nazwa.includes("Wkład"))).toBe(false);
  });
  it("niezatwierdzony schemat producenta nie jest używany", () => {
    const gaz = produkty.find((p) => p.kategoria === "kociol-gazowy")!;
    expect(regulaDla(gaz, schematy)).toBeNull();
    const z = zbudujZestaw({ kategoria: "kociol-gazowy", mocKw: 10, klasa: "srednia", woj: "małopolskie", powiat: "Kraków", komin: "z_wkladem", stawki })!;
    expect(z.schemat).toBeNull();
    expect(z.doWeryfikacji.join(" ")).toContain("schematu");
    expect(z.kompletny).toBe(false);
    expect(z.suma).toBeNull(); // bez automatycznego zestawu – „wycena po kontakcie”, nie zaniżona suma
  });
  it("brak cennika w regionie → suma null (wycena po kontakcie)", () => {
    const z = zbudujZestaw({ kategoria: "kociol-pellet", mocKw: 14, klasa: "srednia", woj: "podlaskie", powiat: "białostocki", komin: "z_wkladem", stawki })!;
    expect(z.suma).toBeNull();
    expect(z.cennikMontazu).toContain("wycena po kontakcie");
  });
  it("cennik z bazy: montaż wyceniony i opisany, czyj cennik użyto", () => {
    const z = zbudujZestaw({ kategoria: "kociol-pellet", mocKw: 14, klasa: "srednia", woj: "małopolskie", powiat: "Kraków", komin: "z_wkladem", stawki })!;
    expect(z.bom.filter((b) => b.rodzaj === "montaz").every((b) => b.cena != null && b.demo)).toBe(true);
    expect(z.cennikMontazu).toBe("cennik regionalny (małopolskie)");
  });
  it("bez wierszy cennika (np. brak bazy) → montaż null, nie liczba", () => {
    const z = zbudujZestaw({ kategoria: "kociol-pellet", mocKw: 14, klasa: "srednia", woj: "małopolskie", powiat: "Kraków", komin: "z_wkladem", stawki: [] })!;
    expect(z.bom.filter((b) => b.rodzaj === "montaz").every((b) => b.cena === null)).toBe(true);
    expect(z.suma).toBeNull();
  });
  it("produkty z danych startowych nie mają wymyślonych wartości", () => {
    for (const p of produkty.filter((x) => !x.demo)) {
      expect(p.mocKw).toBeNull();
      expect(p.cenaBrutto).toBeNull();
      expect(p.status).toBe("do_weryfikacji");
      expect(p.wymogiKominowe.every((w) => w.wartosc === null)).toBe(true);
    }
  });
  it("dotacja nie jest liczona bez reguł z dokumentów programu", () => {
    const z = zbudujZestaw({ kategoria: "pompa-ciepla-powietrze-woda", mocKw: 9, klasa: "srednia", woj: "małopolskie", powiat: "Kraków", komin: "brak", stawki })!;
    expect(z.dotacja).toBeNull();
    expect(z.szacunekDotacji.status).toBe("do_weryfikacji");
  });
  it("dotacja z reguły (fikstura): kwota tylko przy znanym dochodzie, gaz niekwalifikowany", () => {
    // Wartości umowne – NIE dane programu.
    const regulaDotacji: RegulaDotacjiWiersz = {
      wersja: 1, obowiazujeOd: null, obowiazujeDo: null,
      dane: DaneRegulyDotacji.parse({
        progi: { najwyzszy: { maksDochodWieloosobowe: 100 }, podwyzszony: { maksDochodWieloosobowe: 200 }, podstawowy: { maksDochodWieloosobowe: 300 } },
        kwoty: { "pompa-ciepla-powietrze-woda": { podstawowy: { kwotaMax: 1 } } },
      }),
    };
    const args = { mocKw: 9, klasa: "srednia" as const, woj: "małopolskie", powiat: "Kraków", komin: "brak" as const, stawki, regulaDotacji };
    expect(zbudujZestaw({ ...args, kategoria: "pompa-ciepla-powietrze-woda" })!.dotacja).toBeNull();
    const z = zbudujZestaw({ ...args, kategoria: "pompa-ciepla-powietrze-woda", dochodNaOsobe: 250, gospodarstwo: "wieloosobowe" })!;
    expect(z.dotacja).toBe(1);
    expect(z.szacunekDotacji.status).toBe("szacunek");
    const g = zbudujZestaw({ ...args, kategoria: "kociol-gazowy", mocKw: 10, komin: "z_wkladem", dochodNaOsobe: 250, gospodarstwo: "wieloosobowe" })!;
    expect(g.dotacja).toBeNull();
    expect(g.szacunekDotacji.status).toBe("niekwalifikowane");
  });
  it("przepisy regionu: preferuje urządzenie dozwolone, niedozwolone tylko bez alternatywy – z ostrzeżeniem", () => {
    const args = { kategoria: "kociol-pellet", mocKw: 14, klasa: "srednia" as const, woj: "małopolskie", powiat: "Kraków", komin: "z_wkladem" as const, stawki };
    // Bez filtra: najmniejsza wystarczająca moc.
    expect(wybierzUrzadzenie("kociol-pellet", 14, "srednia")?.slug).toBe("demotherm-pellet-16");
    // Filtr wyklucza najmniejszy – wybieramy dozwolony, bez ostrzeżenia.
    const tylko25 = (p: { slug: string }) => p.slug !== "demotherm-pellet-16";
    const z = zbudujZestaw({ ...args, dozwolony: tylko25 })!;
    expect(z.produkt.slug).toBe("demotherm-pellet-25");
    expect(z.niedozwolonyWRegionie).toBe(false);
    expect(z.doWeryfikacji).not.toContain(OSTRZEZENIE_NIEDOZWOLONY);
    // Nic nie jest dozwolone – pokazujemy najlepsze dopasowanie, ale z ostrzeżeniem.
    const n = zbudujZestaw({ ...args, dozwolony: () => false })!;
    expect(n.produkt.slug).toBe("demotherm-pellet-16");
    expect(n.niedozwolonyWRegionie).toBe(true);
    expect(n.doWeryfikacji).toContain(OSTRZEZENIE_NIEDOZWOLONY);
    // trzyWersje przekazuje filtr do każdej wersji.
    const w = trzyWersje({ ...args, dozwolony: tylko25, schematy });
    expect(w.find((x) => x.klasa === "srednia")?.zestaw?.produkt.slug).toBe("demotherm-pellet-25");
  });
});

describe("zestawy – reguły schematów i BOM", () => {
  const args = { kategoria: "kociol-pellet", mocKw: 14, klasa: "srednia" as const, woj: "małopolskie", powiat: "Kraków", komin: "z_wkladem" as const, stawki };
  const zatw = (r: RegulaSchematu): RegulaSchematu => ({ ...r, status: "zatwierdzony", zatwierdzil: "nadzor@test" });

  it("osprzęt ze schematu trafia do BOM z ilościami i odwołaniem do schematu", () => {
    const z = zbudujZestaw(args)!;
    const osp = z.bom.filter((b) => b.rodzaj === "osprzet");
    expect(osp.length).toBe(schematy[0].elementy.length);
    expect(osp.find((b) => b.nazwa.includes("Grupa pompowa"))?.ilosc).toBe(2);
    expect(osp.every((b) => b.uwaga?.startsWith("wg schematu"))).toBe(true);
    expect(z.kompletny).toBe(true);
    expect(z.suma).not.toBeNull();
  });
  it("wycofany albo szkic schematu nie jest używany", () => {
    const bez = schematy.map((r) => (r.id === "demo-s1" ? { ...r, status: "wycofany" as const, zatwierdzil: null } : r));
    const z = zbudujZestaw({ ...args, schematy: bez })!;
    expect(z.schemat).toBeNull();
    expect(z.bom.some((b) => b.rodzaj === "osprzet")).toBe(false);
    // status „zatwierdzony” bez osoby zatwierdzającej też nie wystarcza
    const bezOsoby = schematy.map((r) => (r.id === "demo-s1" ? { ...r, zatwierdzil: null } : r));
    expect(zbudujZestaw({ ...args, schematy: bezOsoby })!.schemat).toBeNull();
  });
  it("trzy wersje: osprzęt dobierany w klasie zestawu", () => {
    const b = zbudujZestaw({ ...args, klasa: "budzet", mocKw: 10 })!;
    const p = zbudujZestaw({ ...args, klasa: "premium", mocKw: 18 })!;
    expect(b.bom.find((x) => x.uwaga?.includes("zasobnik"))?.nazwa).toContain("budżet");
    expect(p.bom.find((x) => x.uwaga?.includes("zasobnik"))?.nazwa).toContain("emaliowany");
  });
  it("warunek schematu (rodzaj ogrzewania) niespełniony → brak schematu dla układu, do weryfikacji", () => {
    const tylkoPodl = schematy.map((r) => (r.id === "demo-s1" ? { ...r, warunki: { ...r.warunki, ogrzewanie: ["podlogowka" as const] } } : r));
    const z = zbudujZestaw({ ...args, schematy: tylkoPodl, ogrzewanie: "grzejniki" })!;
    expect(z.schemat).toBeNull();
    expect(z.doWeryfikacji.join(" ")).toContain("nie podaje schematu dla tego układu");
    const ok = zbudujZestaw({ ...args, schematy: tylkoPodl, ogrzewanie: "podlogowka" })!;
    expect(ok.schemat?.id).toBe("demo-s1");
    // nieznany rodzaj ogrzewania → schemat użyty, warunek do potwierdzenia przez instalatora
    const nz = zbudujZestaw({ ...args, schematy: tylkoPodl })!;
    expect(nz.schemat?.id).toBe("demo-s1");
    expect(nz.doWeryfikacji.join(" ")).toContain("instalator potwierdzi");
  });
  it("schemat przypisany do konkretnego modelu ma pierwszeństwo", () => {
    const wlasny = zatw({ ...schematy[0], id: "m16", nazwa: "Tylko Pellet 16", produkty: ["demotherm-pellet-16"], elementy: [{ rodzaj: "naczynie", ilosc: 1, opis: "naczynie", pojemnoscL: null, osprzet: null }] });
    const z = zbudujZestaw({ ...args, schematy: [...schematy, wlasny] })!;
    expect(z.schemat?.id).toBe("m16");
  });
  it("bufor: pojemność z karty urządzenia (atrybut producenta) → bufor o wystarczającej pojemności", () => {
    const z = zbudujZestaw({ ...args, kategoria: "kociol-zgazowujacy-drewno", mocKw: 16 })!;
    expect(z.bom.some((b) => b.nazwa.includes("Bufor 1000"))).toBe(true);
  });
  it("zasobnik: pojemność z doboru C.W.U.; brak osprzętu tej pojemności → do weryfikacji, bez sumy", () => {
    const z = zbudujZestaw({ ...args, cwuZasobnikL: 300 })!;
    expect(z.doWeryfikacji.join(" ")).toContain("min. 300 l");
    expect(z.kompletny).toBe(false);
    expect(z.suma).toBeNull();
    const ok = zbudujZestaw({ ...args, cwuZasobnikL: 150 })!;
    expect(ok.bom.some((b) => b.nazwa.includes("200 l"))).toBe(true);
    expect(ok.bom.find((b) => b.nazwa.includes("200 l"))?.uwaga).not.toContain("do weryfikacji");
    const brak = zbudujZestaw(args)!;
    expect(brak.bom.find((b) => b.nazwa.includes("Zasobnik"))?.uwaga).toContain("pojemność do weryfikacji");
  });
  it("wymaganaPojemnosc i dobierzOsprzet: najmniejszy spełniający, osprzęt narzucony przez producenta", () => {
    const p = produkty.find((x) => x.slug === "demotherm-wood-18")!;
    expect(wymaganaPojemnosc({ rodzaj: "bufor", ilosc: 1, opis: "b", pojemnoscL: 500, osprzet: null }, p)).toBe(1000);
    expect(wymaganaPojemnosc({ rodzaj: "zasobnik", ilosc: 1, opis: "z", pojemnoscL: null, osprzet: null }, p, null)).toBeNull();
    expect(dobierzOsprzet({ rodzaj: "bufor", ilosc: 1, opis: "b", pojemnoscL: null, osprzet: null }, "srednia", 50)?.slug).toBe("sprzeglo");
    expect(dobierzOsprzet({ rodzaj: "bufor", ilosc: 1, opis: "b", pojemnoscL: null, osprzet: null }, "srednia", 101)?.slug).toBe("bufor-1000");
    expect(dobierzOsprzet({ rodzaj: "bufor", ilosc: 1, opis: "b", pojemnoscL: null, osprzet: null }, "srednia", 5000)).toBeNull();
    expect(dobierzOsprzet({ rodzaj: "zawor", ilosc: 1, opis: "z", pojemnoscL: null, osprzet: "naczynie-25" }, "srednia", null)?.slug).toBe("naczynie-25");
  });
  it("komin: „musi” w BOM z montażem, „powinno” jako opcja poza sumą, pozostałe „musi” do sprawdzenia", () => {
    const z = zbudujZestaw({ ...args, komin: "bez_wkladu" })!;
    expect(z.bom.some((b) => b.rodzaj === "komin" && b.nazwa.includes("Wkład"))).toBe(true);
    expect(z.bom.some((b) => b.rodzaj === "montaz" && b.nazwa.toLowerCase().includes("wkład"))).toBe(true);
    expect(z.zalecenia.map((b) => b.nazwa).join(" ")).toContain("Regulator");
    const sumaBom = z.bom.reduce((a, b) => a + (b.cena ?? 0) * b.ilosc, 0);
    expect(z.suma).toBe(sumaBom); // zalecenia nie wchodzą do sumy
    expect(z.kominDoSprawdzenia.join(" ")).toContain("ciąg");
  });
  it("komin z wkładem: wkład nie jest dokupowany, ale rodzaj wkładu do sprawdzenia", () => {
    const z = zbudujZestaw(args)!;
    expect(z.bom.some((b) => b.nazwa.includes("Wkład"))).toBe(false);
    expect(z.kominDoSprawdzenia.join(" ")).toContain("istniejący wkład");
  });
  it("brak komina przy wymaganiu producenta → do weryfikacji, bez automatycznej sumy", () => {
    const z = zbudujZestaw({ ...args, komin: "brak" })!;
    expect(z.doWeryfikacji.join(" ")).toContain("Brak komina");
    expect(z.suma).toBeNull();
  });
  it("urządzenie bez wymogów kominowych (pompa) – bez elementów kominowych", () => {
    const z = zbudujZestaw({ ...args, kategoria: "pompa-ciepla-powietrze-woda", mocKw: 9, komin: "brak", ogrzewanie: "grzejniki" })!;
    expect(z.bom.some((b) => b.rodzaj === "komin")).toBe(false);
    expect(z.kompletny).toBe(true);
  });
  it("„od X zł” liczone tylko z kompletnego zestawu (gaz bez zatwierdzonego schematu → null)", () => {
    const pellet = produkty.find((x) => x.slug === "demotherm-pellet-16") as Produkt;
    const gaz = produkty.find((x) => x.kategoria === "kociol-gazowy") as Produkt;
    expect(zMontazemOd(pellet, "małopolskie", "Kraków", stawki, schematy)).not.toBeNull();
    expect(zMontazemOd(gaz, "małopolskie", "Kraków", stawki, schematy)).toBeNull();
    expect(zMontazemOd(pellet, "małopolskie", "Kraków", stawki, [])).toBeNull();
  });
});

describe("osprzęt narzucony slugiem w schemacie", () => {
  const drewno = (osprzetSlug: string, rodzaj = "bufor"): RegulaSchematu[] => schematy.map((r) => r.id === "demo-s2"
    ? { ...r, elementy: r.elementy.map((e) => (e.rodzaj === "bufor" ? { ...e, rodzaj, osprzet: osprzetSlug } : e)) }
    : r);
  const args = { kategoria: "kociol-zgazowujacy-drewno", mocKw: 16, klasa: "srednia" as const, woj: "małopolskie", powiat: "Kraków", komin: "z_wkladem" as const, stawki };
  it("zgodny rodzaj i wystarczająca pojemność → w BOM", () => {
    const z = zbudujZestaw({ ...args, schematy: drewno("bufor-1000") })!;
    expect(z.bom.some((b) => b.nazwa.includes("Bufor 1000"))).toBe(true);
  });
  it("za mała pojemność → do weryfikacji, bez automatycznej sumy", () => {
    const z = zbudujZestaw({ ...args, schematy: drewno("sprzeglo") })!;
    expect(z.bom.some((b) => b.nazwa.includes("Sprzęgło"))).toBe(false);
    expect(z.doWeryfikacji.join(" ")).toContain("wymagane min.");
    expect(z.kompletny).toBe(false);
    expect(z.suma).toBeNull();
  });
  it("niezgodny rodzaj → do weryfikacji", () => {
    const z = zbudujZestaw({ ...args, schematy: drewno("naczynie-25") })!;
    expect(z.doWeryfikacji.join(" ")).toContain("nie pasuje do rodzaju");
    expect(z.kompletny).toBe(false);
  });
  it("niezgodnoscNarzuconego: brak slugu = bez sprawdzania, nieznana pojemność przy wymaganej = niezgodność", () => {
    const zawor = { slug: "z", nazwa: "Z", rodzaj: "zawor", klasa: "srednia" as const, cenaBrutto: 1, jednostka: "szt.", demo: true };
    expect(niezgodnoscNarzuconego({ rodzaj: "bufor", ilosc: 1, opis: "b", pojemnoscL: null, osprzet: null }, zawor, null)).toBeNull();
    expect(niezgodnoscNarzuconego({ rodzaj: "zawor", ilosc: 1, opis: "z", pojemnoscL: null, osprzet: "z" }, zawor, null)).toBeNull();
    expect(niezgodnoscNarzuconego({ rodzaj: "zawor", ilosc: 1, opis: "z", pojemnoscL: null, osprzet: "z" }, zawor, 100)).toContain("nieznaną pojemność");
  });
});

describe("zestaw dla instalatora z danych zapisanych w zapytaniu", () => {
  it("ogrzewanie i zasobnik C.W.U. z daneDomu / wynikDoboru", () => {
    expect(daneZestawuZZapytania({ ogrzewanie: "podlogowka" }, { cwu: { zasobnikL: 200 } })).toEqual({ ogrzewanie: "podlogowka", cwuZasobnikL: 200 });
  });
  it("brak lub niepoprawne dane → nieznane (do weryfikacji), bez zgadywania", () => {
    expect(daneZestawuZZapytania(null, null)).toEqual({ ogrzewanie: undefined, cwuZasobnikL: null });
    expect(daneZestawuZZapytania({ ogrzewanie: "kominek" }, { cwu: { zasobnikL: -5 } })).toEqual({ ogrzewanie: undefined, cwuZasobnikL: null });
    expect(daneZestawuZZapytania([], { cwu: "x" }).cwuZasobnikL).toBeNull();
  });
  it("ten sam zestaw co u klienta: zasobnik z doboru C.W.U. wpływa na BOM", () => {
    const baza = { kategoria: "kociol-pellet", mocKw: 14, klasa: "srednia" as const, woj: "małopolskie", powiat: "Kraków", komin: "z_wkladem" as const, stawki };
    const klient = zbudujZestaw({ ...baza, ogrzewanie: "grzejniki", cwuZasobnikL: 300 })!;
    const instalator = zbudujZestaw({ ...baza, ...daneZestawuZZapytania({ ogrzewanie: "grzejniki" }, { cwu: { zasobnikL: 300 } }) })!;
    expect(instalator.bom).toEqual(klient.bom);
    expect(instalator.doWeryfikacji).toEqual(klient.doWeryfikacji);
  });
});
