/**
 * Zamówienia do hurtowni – szkielet etapu 15 (sekcja 14): pozycje z BOM zestawu, statusy, eksport CSV.
 * Bez płatności i bez wysyłki: adapter wysyłki jest atrapą (nic nie opuszcza systemu).
 */
import { z } from "zod";
import { doCsv } from "@/lib/raporty/csv";
import { sumaIloczynow } from "./ceny";

export type StatusZamowienia = "SZKIC" | "DO_WYSLANIA" | "WYSLANE" | "POTWIERDZONE" | "DOSTARCZONE" | "ANULOWANE" | "ZWROT" | "REKLAMACJA";

export const ETYKIETY_STATUSU_ZAMOWIENIA: Record<StatusZamowienia, string> = {
  SZKIC: "szkic", DO_WYSLANIA: "do wysłania", WYSLANE: "wysłane (atrapa)", POTWIERDZONE: "potwierdzone przez hurtownię",
  DOSTARCZONE: "dostarczone", ANULOWANE: "anulowane", ZWROT: "zwrot", REKLAMACJA: "reklamacja",
};

export const PRZEJSCIA_ZAMOWIENIA: Record<StatusZamowienia, StatusZamowienia[]> = {
  SZKIC: ["DO_WYSLANIA", "ANULOWANE"],
  DO_WYSLANIA: ["WYSLANE", "SZKIC", "ANULOWANE"],
  WYSLANE: ["POTWIERDZONE", "ANULOWANE"],
  POTWIERDZONE: ["DOSTARCZONE", "ANULOWANE"],
  DOSTARCZONE: ["ZWROT", "REKLAMACJA"],
  REKLAMACJA: ["DOSTARCZONE", "ZWROT"],
  ZWROT: [],
  ANULOWANE: [],
};

export function sprawdzPrzejscie(z: StatusZamowienia, na: StatusZamowienia, o: { pozycji: number; bezCeny: number }): { ok: true } | { ok: false; blad: string } {
  if (!PRZEJSCIA_ZAMOWIENIA[z].includes(na)) return { ok: false, blad: `Nie można zmienić statusu z „${ETYKIETY_STATUSU_ZAMOWIENIA[z]}” na „${ETYKIETY_STATUSU_ZAMOWIENIA[na]}”.` };
  if (na === "DO_WYSLANIA" && o.pozycji === 0) return { ok: false, blad: "Zamówienie nie ma pozycji." };
  if (na === "DO_WYSLANIA" && o.bezCeny > 0) return { ok: false, blad: `Nie można przekazać zamówienia do wysłania – pozycje bez ceny zakupu (do weryfikacji): ${o.bezCeny}. Wczytaj cennik tej hurtowni z brakującymi pozycjami i utwórz zamówienie ponownie.` };
  return { ok: true };
}

/** Pozycja BOM zapisana w zapytaniu (src/lib/zestawy.ts, PozycjaBom). */
export const schematPozycjiBom = z.object({
  nazwa: z.string().min(1).max(300),
  ilosc: z.number().positive(),
  jednostka: z.string().max(20),
  rodzaj: z.enum(["urzadzenie", "osprzet", "komin", "montaz"]),
  slug: z.string().max(200).optional(),
  demo: z.boolean().optional(),
});

export interface ProduktZamowienia { id: string; slug: string; ean: string | null; kodProducenta: string | null }

export interface NowaPozycja {
  produktId: string | null; nazwa: string; ilosc: number; jednostka: string; ean: string | null; kodProducenta: string | null;
  cenaZakupuNetto: number | null; uwaga: string | null;
}

/**
 * BOM → pozycje zamówienia: bez prac montażowych (to usługa instalatora, nie towar z hurtowni).
 * Cena zakupu = ostatnia cena TEJ hurtowni; brak = null (do weryfikacji), bez zgadywania.
 */
export function pozycjeZBom(bom: unknown, produkty: ProduktZamowienia[], cenyHurtowni: Map<string, number>): { pozycje: NowaPozycja[]; bledy: string[] } {
  if (!Array.isArray(bom) || bom.length === 0) return { pozycje: [], bledy: ["Zapytanie nie ma zapisanego zestawu (BOM)."] };
  const bySlug = new Map(produkty.map((p) => [p.slug, p]));
  const pozycje: NowaPozycja[] = [];
  const bledy: string[] = [];
  bom.forEach((surowa, i) => {
    const r = schematPozycjiBom.safeParse(surowa);
    if (!r.success) { bledy.push(`Pozycja BOM ${i + 1}: niepoprawne dane.`); return; }
    const b = r.data;
    if (b.rodzaj === "montaz") return;
    const p = b.slug ? bySlug.get(b.slug) : undefined;
    const cena = p ? cenyHurtowni.get(p.id) ?? null : null;
    const uwagi = [!p ? "produkt do wskazania (brak powiązania z bazą)" : null, cena == null ? "cena zakupu do weryfikacji" : null].filter(Boolean);
    pozycje.push({
      produktId: p?.id ?? null, nazwa: b.nazwa, ilosc: b.ilosc, jednostka: b.jednostka, ean: p?.ean ?? null, kodProducenta: p?.kodProducenta ?? null,
      cenaZakupuNetto: cena, uwaga: uwagi.length ? uwagi.join("; ") : null,
    });
  });
  if (!pozycje.length && !bledy.length) bledy.push("BOM zawiera tylko prace montażowe – nie ma czego zamawiać.");
  return { pozycje, bledy };
}

/** Suma netto zamówienia (dokładnie, do grosza ROUND_HALF_UP) albo null, gdy którakolwiek pozycja nie ma ceny (nie pokazujemy zaniżonej kwoty). */
export function sumaNetto(pozycje: { ilosc: number; cenaZakupuNetto: number | null }[]): number | null {
  if (!pozycje.length || pozycje.some((p) => p.cenaZakupuNetto == null)) return null;
  return sumaIloczynow(pozycje.map((p) => ({ ilosc: p.ilosc, cena: p.cenaZakupuNetto! })));
}

const liczbaPl = (v: number | null) => (v == null ? "" : String(v).replace(".", ","));

/** CSV dla hurtowni (separator „;”, BOM, przecinek dziesiętny – jak polski Excel). */
export function csvZamowienia(z: { numer: string; pozycje: NowaPozycja[] }): string {
  return doCsv(
    ["numer_zamowienia", "lp", "ean", "kod_producenta", "nazwa", "ilosc", "jednostka", "cena_zakupu_netto", "uwaga"],
    z.pozycje.map((p, i) => [z.numer, i + 1, p.ean, p.kodProducenta, p.nazwa, liczbaPl(p.ilosc), p.jednostka, liczbaPl(p.cenaZakupuNetto), p.uwaga]),
  );
}

/** Adapter wysyłki zamówień do hurtowni (e-mail / API w przyszłości). */
export interface AdapterZamowien { nazwa: string; wyslij(z: { numer: string; csv: string }): Promise<{ ok: boolean; komunikat: string }> }

/** Atrapa: niczego nie wysyła, tylko potwierdza, że zamówienie byłoby gotowe do wysłania. */
export const adapterAtrapa: AdapterZamowien = {
  nazwa: "atrapa",
  async wyslij(z) {
    return { ok: true, komunikat: `Atrapa adaptera: zamówienie ${z.numer} NIE zostało wysłane do hurtowni (etap 15 – szkielet).` };
  },
};
