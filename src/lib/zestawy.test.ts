import { describe, expect, it } from "vitest";
import { OSTRZEZENIE_NIEDOZWOLONY, trzyWersje, wybierzUrzadzenie, zbudujZestaw, regulaDla } from "@/lib/zestawy";
import { DaneRegulyDotacji, type RegulaDotacjiWiersz } from "@/lib/dotacje/reguly";
import { produkty } from "@/lib/demo/katalog";
import type { WierszStawki } from "@/lib/cenniki/wybor";

// Fikstura: wiersze jak z bazy (wartości pokazowe z seeda, demo = true).
const od = new Date("2026-01-01");
const reg = (pozycja: string, kwota: number): WierszStawki => ({ pozycja, kwota, instalatorId: null, woj: "małopolskie", powiat: null, obowiazujeOd: od, demo: true });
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
    expect(regulaDla(gaz)).toBeNull();
    const z = zbudujZestaw({ kategoria: "kociol-gazowy", mocKw: 10, klasa: "srednia", woj: "małopolskie", powiat: "Kraków", komin: "z_wkladem", stawki })!;
    expect(z.schemat).toBeNull();
    expect(z.doWeryfikacji.join(" ")).toContain("schematu");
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
    const w = trzyWersje({ ...args, dozwolony: tylko25 });
    expect(w.find((x) => x.klasa === "srednia")?.zestaw?.produkt.slug).toBe("demotherm-pellet-25");
  });
});
