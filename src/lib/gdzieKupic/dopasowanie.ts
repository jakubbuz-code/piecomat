/**
 * Dopasowanie pozycji feedu sklepu do produktów katalogu: EAN → kod producenta (jednoznaczny) → ręczne powiązanie
 * z kolejki w panelu. Ten sam algorytm co przy cennikach hurtowni (src/lib/hurtownie/dopasowanie.ts).
 * Podpowiedź po nazwie jest tylko podpowiedzią dla nadzoru – nigdy nie wiąże automatycznie.
 */
import { dopasujWiersz, zbudujIndeks, type IndeksProduktow, type WynikDopasowania } from "@/lib/hurtownie/dopasowanie";
import type { PozycjaFeedu } from "./feed";

export { zbudujIndeks, type IndeksProduktow };

export const dopasujPozycje = (p: Pick<PozycjaFeedu, "ean" | "kodProducenta" | "klucz">, ind: IndeksProduktow): WynikDopasowania =>
  dopasujWiersz({ ean: p.ean, kodProducenta: p.kodProducenta, klucz: p.klucz }, ind);

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/ł/g, "l").replace(/[^a-z0-9]+/g, " ").trim();

/** Produkt, którego producent i model występują w nazwie pozycji (najdłuższy model wygrywa). null = brak podpowiedzi. */
export function podpowiedzPoNazwie<T extends { id: string; producent: string; model: string }>(nazwa: string | null, produkty: T[]): T | null {
  if (!nazwa) return null;
  const n = ` ${norm(nazwa)} `;
  let najlepszy: T | null = null;
  for (const p of produkty) {
    const m = norm(p.model);
    if (m.length < 3 || !n.includes(` ${m} `) || !n.includes(norm(p.producent))) continue;
    if (!najlepszy || m.length > norm(najlepszy.model).length) najlepszy = p;
  }
  return najlepszy;
}
