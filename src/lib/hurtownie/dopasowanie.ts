import { createHash } from "node:crypto";
import { normalizujEan, normalizujKod, wariantyEan, type Dziesietny, type Rekord } from "./csv";
import { zastosujProfil, type BladWiersza, type Profil, type WierszCennika } from "./mapowanie";

/** Produkty z bazy przygotowane do dopasowania. */
export interface IndeksProduktow {
  /** GTIN-14 (zera z lewej) → id produktu */
  poEan: Map<string, string>;
  /** znormalizowany kod producenta → id produktów (kilka = niejednoznaczne) */
  poKodzie: Map<string, string[]>;
  /** zapisane ręczne powiązania tej hurtowni: klucz wiersza → id produktu */
  reczne: Map<string, string>;
}

export function zbudujIndeks(produkty: { id: string; ean: string | null; kodProducenta: string | null }[], reczne: { klucz: string; produktId: string }[]): IndeksProduktow {
  const poEan = new Map<string, string>();
  const poKodzie = new Map<string, string[]>();
  for (const p of produkty) {
    if (p.ean) poEan.set(normalizujEan(p.ean), p.id);
    if (p.kodProducenta) {
      const k = normalizujKod(p.kodProducenta);
      if (k) poKodzie.set(k, [...(poKodzie.get(k) ?? []), p.id]);
    }
  }
  return { poEan, poKodzie, reczne: new Map(reczne.map((r) => [r.klucz, r.produktId])) };
}

export type SposobDopasowania = "ean" | "kod" | "reczne";
export type WynikDopasowania = { produktId: string; sposob: SposobDopasowania } | { produktId: null; uwaga?: string };

/** Kolejność: EAN → kod producenta (tylko jednoznaczny) → ręczne powiązanie zapisane w panelu. */
export function dopasujWiersz(w: Pick<WierszCennika, "ean" | "kodProducenta" | "klucz">, ind: IndeksProduktow): WynikDopasowania {
  const ean = w.ean ? normalizujEan(w.ean) : null;
  if (ean) {
    const id = ind.poEan.get(ean);
    if (id) return { produktId: id, sposob: "ean" };
  }
  let uwaga: string | undefined;
  if (w.kodProducenta) {
    const ids = ind.poKodzie.get(normalizujKod(w.kodProducenta)) ?? [];
    if (ids.length === 1) return { produktId: ids[0], sposob: "kod" };
    if (ids.length > 1) uwaga = `Kod producenta pasuje do ${ids.length} produktów – wybierz ręcznie.`;
  }
  // Powiązania zapisane przed normalizacją GTIN mogą mieć klucz EAN-13 / EAN-8 – szukamy też tych zapisów.
  const klucze = ean ? [...new Set([w.klucz, ...wariantyEan(ean)])] : [w.klucz];
  const r = klucze.map((k) => ind.reczne.get(k)).find(Boolean);
  if (r) return { produktId: r, sposob: "reczne" };
  return { produktId: null, uwaga };
}

export interface PozycjaDopasowana { l: number; klucz: string; produktId: string; sposob: SposobDopasowania; cena: number; nazwa: string | null; dostepnosc: string | null; jednostka: string | null }
export interface PozycjaNowa { l: number; klucz: string; ean: string | null; kodProducenta: string | null; nazwa: string | null; cena: number; uwaga?: string }

export interface RaportImportu {
  naglowki: string[];
  brakKolumn: string[];
  /** Pierwsze wiersze pliku bez zmian – podgląd przed zatwierdzeniem. */
  podglad: Rekord[];
  dopasowane: PozycjaDopasowana[];
  nowe: PozycjaNowa[];
  bledy: BladWiersza[];
}

export const WIERSZE_PODGLADU = 10;

/** Cały import bez bazy: rekordy CSV + profil + indeks produktów → raport (dopasowane / nowe / błędy). */
export function budujRaport(rekordy: Rekord[], bledyParsowania: BladWiersza[], profil: Pick<Profil, "naglowek" | "pominWierszy" | "kolumny"> & { dziesietny: Dziesietny }, ind: IndeksProduktow): RaportImportu {
  const m = zastosujProfil(rekordy, profil);
  const podglad = rekordy.slice(profil.pominWierszy, profil.pominWierszy + WIERSZE_PODGLADU + (profil.naglowek ? 1 : 0));
  const dopasowane: PozycjaDopasowana[] = [];
  const nowe: PozycjaNowa[] = [];
  for (const w of m.wiersze) {
    const d = dopasujWiersz(w, ind);
    if (d.produktId !== null) dopasowane.push({ l: w.l, klucz: w.klucz, produktId: d.produktId, sposob: d.sposob, cena: w.cenaZakupuNetto, nazwa: w.nazwa, dostepnosc: w.dostepnosc, jednostka: w.jednostka });
    else nowe.push({ l: w.l, klucz: w.klucz, ean: w.ean, kodProducenta: w.kodProducenta, nazwa: w.nazwa, cena: w.cenaZakupuNetto, ...(d.uwaga ? { uwaga: d.uwaga } : {}) });
  }
  // Dwa wiersze pliku wskazujące ten sam produkt (np. EAN i osobno kod) – drugi to błąd, nie zgadujemy, która cena jest właściwa.
  const zajete = new Map<string, number>();
  const unikalne: PozycjaDopasowana[] = [];
  const bledy = [...bledyParsowania, ...m.bledy];
  for (const d of dopasowane) {
    const l = zajete.get(d.produktId);
    if (l != null) { bledy.push({ l: d.l, powod: `Ten sam produkt co w linii ${l} – pozycja pominięta.` }); continue; }
    zajete.set(d.produktId, d.l);
    unikalne.push(d);
  }
  bledy.sort((a, b) => a.l - b.l);
  return { naglowki: m.naglowki, brakKolumn: m.brakKolumn, podglad, dopasowane: unikalne, nowe, bledy };
}

/**
 * Skrót raportu, który użytkownik oglądał przed zatwierdzeniem. Zatwierdzenie przelicza raport ponownie –
 * inny skrót = zmieniły się dane (profil, powiązania, produkty) i podgląd jest nieaktualny.
 */
export function skrotRaportu(r: Pick<RaportImportu, "brakKolumn" | "dopasowane" | "nowe" | "bledy">): string {
  const tresc = JSON.stringify([
    r.brakKolumn,
    r.dopasowane.map((d) => [d.l, d.klucz, d.produktId, d.cena, d.dostepnosc, d.jednostka]),
    r.nowe.map((n) => [n.l, n.klucz, n.cena]),
    r.bledy.map((b) => [b.l, b.powod]),
  ]);
  return createHash("sha256").update(tresc).digest("hex");
}
