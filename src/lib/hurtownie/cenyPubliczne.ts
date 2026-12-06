import "server-only";
import { bazaDostepna } from "@/lib/db";
import { osprzet, produkty } from "@/lib/demo/katalog";
import type { CenyBazy } from "@/lib/zestawy";
import { cenyProduktowPoSlugach } from "./serwer";

/**
 * Ceny sprzedaży brutto dla strony publicznej (sekcja 6 → karta produktu „od X zł*” i zestawy).
 * Produkt w bazie: cena z cenaProduktu() (hurtownia + marża + VAT → cena z panelu); brak = null („wycena po kontakcie”).
 * Produktu nie ma w bazie albo baza niedostępna → zostają ceny katalogu (dane pokazowe, oznaczone „demo”).
 */
export async function cenyPubliczne(slugi: string[] = [...produkty.map((p) => p.slug), ...osprzet.map((o) => o.slug)]): Promise<CenyBazy> {
  if (!bazaDostepna()) return new Map();
  try {
    const m = await cenyProduktowPoSlugach(slugi);
    return new Map([...m].map(([slug, c]) => [slug, { brutto: c.cena.brutto, demo: c.demo }]));
  } catch (e) {
    console.error("Ceny publiczne: odczyt z bazy nie powiódł się – używam katalogu.", (e as Error).message);
    return new Map();
  }
}
