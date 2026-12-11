/**
 * Oferty POKAZOWE (demo = true) do podglądu modułu „Gdzie kupić”.
 * Sklepy są fikcyjne („Sklep pokazowy A/B/C”), ceny wyliczone z pokazowych cen DemoTherm – to NIE są ceny żadnego
 * prawdziwego sklepu. Adresy w domenie .invalid (zarezerwowana, nigdy nie działa); przekierowanie /idz/ prowadzi
 * dla ofert demo na stronę informacyjną Piecomatu, a nie do sklepu.
 */
import type { Produkt } from "@/lib/typy";
import type { Dostepnosc, OfertaPubliczna } from "./oferty";

export interface SklepPokazowy { sklep: string; mnoznik: number; kosztDostawy: number | null; dostawaOpis: string | null; dostepnosc: Dostepnosc }

export const SKLEPY_POKAZOWE: SklepPokazowy[] = [
  { sklep: "Sklep pokazowy A", mnoznik: 0.97, kosztDostawy: 0, dostawaOpis: "darmowa dostawa", dostepnosc: "DOSTEPNY" },
  { sklep: "Sklep pokazowy B", mnoznik: 1, kosztDostawy: 149, dostawaOpis: "paleta", dostepnosc: "DO_3_DNI" },
  { sklep: "Sklep pokazowy C", mnoznik: 1.04, kosztDostawy: null, dostawaOpis: null, dostepnosc: "DO_TYGODNIA" },
];

/** Demo dostaje długą ważność, żeby podgląd na stagingu nie znikał po kilku dniach bez importu. */
export const WAZNOSC_DEMO_GODZIN = 24 * 365;

export const DOMENA_DEMO = "sklep-pokazowy.invalid";

const zaokr10 = (x: number) => Math.round(x / 10) * 10;

/** Oferty pokazowe produktu demo z ceną; produkty bez ceny albo nie-demo – brak ofert. */
export function ofertyPokazowe(p: Pick<Produkt, "slug" | "cenaBrutto" | "demo">, teraz: Date = new Date()): (OfertaPubliczna & { url: string })[] {
  if (!p.demo || p.cenaBrutto == null) return [];
  return SKLEPY_POKAZOWE.map((s, i) => ({
    id: `demo-${i}-${p.slug}`,
    sklep: s.sklep,
    cenaBrutto: zaokr10(p.cenaBrutto! * s.mnoznik),
    kosztDostawy: s.kosztDostawy,
    dostawaOpis: s.dostawaOpis,
    dostepnosc: s.dostepnosc,
    aktualizacja: teraz,
    waznoscGodzin: WAZNOSC_DEMO_GODZIN,
    demo: true,
    url: `https://${DOMENA_DEMO}/${String.fromCharCode(97 + i)}/${p.slug}`,
  }));
}
