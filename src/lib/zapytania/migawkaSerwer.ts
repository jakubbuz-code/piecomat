import "server-only";
import { wycenaZParametrow } from "@/lib/wycenaZParametrow";
import { POWOD_BEZ_ZESTAWU, zbudujMigawke, type MigawkaZapytania } from "./migawka";

/**
 * Migawka leada z parametrów formularza zapytania (te same parametry co w adresie wyniku doboru: kod, metraz, rok,
 * kat, wersja, komin, produkt…). Liczona tym samym kodem co strona wyniku i PDF (wycenaZParametrow), więc
 * instalator widzi to, co klient. Błąd silnika nie blokuje zapytania – wtedy wartości „do weryfikacji”.
 */
export async function migawkaZParametrow(parametry: Record<string, string>): Promise<MigawkaZapytania> {
  try {
    const w = await wycenaZParametrow(parametry);
    const kat = parametry.kat && w.katalog.kategoria(parametry.kat) ? parametry.kat : null;
    const p = parametry.produkt ? w.katalog.produkt(parametry.produkt) ?? null : null;
    const maDom = w.dane.metraz != null || w.dane.rokBudowy !== "nie_wiem";
    return zbudujMigawke({ wynik: maDom ? w.wynik : null, zestaw: kat ? w.zestaw : null, kategoria: kat ?? p?.kategoria ?? null, produkt: p });
  } catch (e) {
    console.error("Migawka zapytania:", e instanceof Error ? e.message : e);
    return { kategoria: parametry.kat || null, produktSlug: parametry.produkt || null, wynikDoboru: null, mocKw: null, bom: null, wycena: { sumaBrutto: null, cennik: null, kompletny: false, doWeryfikacji: [POWOD_BEZ_ZESTAWU] }, dotacja: null };
  }
}
