import "server-only";
import { cache } from "react";
import { bazaDostepna, db } from "@/lib/db";
import * as demo from "@/lib/demo/katalog";
import { cenaSprzedazy } from "@/lib/hurtownie/ceny";
import { naWierszMarzy, stawkaVat } from "@/lib/hurtownie/serwer";
import { mapujAtrybut, mapujKategorie, mapujOsprzet, mapujProdukt } from "./mapowanie";
import { zbudujKatalog, type Katalog } from "./katalog";

export type { Katalog } from "./katalog";

const dec = (v: { toNumber(): number } | null) => (v == null ? null : v.toNumber());

/** Katalog pokazowy z kodu – tylko bez bazy danych (podgląd fazy A). */
export const katalogZKodu = (): Katalog =>
  zbudujKatalog({ kategorie: demo.kategorie, produkty: demo.produkty, osprzet: demo.osprzet, atrybutyKategorii: demo.atrybutyKategorii, zKodu: true });

/**
 * Katalog strony publicznej z bazy (panel produktów → strona). Ceny wg sekcji 6 (hurtownia + marża + VAT → cena z panelu
 * → „wycena po kontakcie”). Produkty pokazowe (demo) tylko przy DEMO_MODE=true. Osprzęt pokazowy z kodu tylko w DEMO_MODE,
 * gdy w bazie nie ma żadnego osprzętu (inaczej zestaw bez elementu = „do weryfikacji”).
 */
export const pobierzKatalog = cache(async (): Promise<Katalog> => {
  if (!bazaDostepna()) return katalogZKodu();
  const trybDemo = process.env.DEMO_MODE === "true";
  const [kat, prod, reguly, vat] = await Promise.all([
    db().kategoria.findMany({ orderBy: [{ kolejnosc: "asc" }, { nazwa: "asc" }], include: { atrybuty: { orderBy: { id: "asc" } }, rodzic: { select: { nazwa: true } } } }),
    db().produkt.findMany({
      where: { status: { not: "ODRZUCONE" }, ...(trybDemo ? {} : { demo: false }) },
      orderBy: [{ model: "asc" }],
      include: {
        producent: true, kategoria: { select: { slug: true, rodzicId: true } }, dokumenty: true, grafiki: true, wymaganiaKominowe: true,
        ceny: { include: { hurtownia: { select: { aktywna: true } } } },
      },
    }),
    db().regulaMarzy.findMany(),
    stawkaVat(),
  ]);
  const meta = new Map(demo.kategorie.map((k) => [k.slug, k]));
  const wiersze = reguly.map(naWierszMarzy);
  const cena = (p: (typeof prod)[number]) => cenaSprzedazy({
    ceny: p.ceny.map((c) => ({ zakupNetto: dec(c.zakupNetto), sprzedazBrutto: dec(c.sprzedazBrutto), zrodlo: c.zrodlo, hurtowniaId: c.hurtowniaId, obowiazujeOd: c.obowiazujeOd, utworzono: c.utworzono, hurtowniaAktywna: c.hurtownia ? c.hurtownia.aktywna : undefined, demo: c.demo })),
    reguly: wiersze,
    produkt: { id: p.id, kategoriaId: p.kategoriaId, kategoriaRodzicId: p.kategoria.rodzicId, producentId: p.producentId },
    vatProc: vat,
  });
  const produkty = prod.filter((p) => !p.jestOsprzetem).map((p) => {
    const c = cena(p);
    // Ocena: jawne kryteria czekają na zatwierdzenie – liczba tylko dla produktów pokazowych (oznaczonych „demo”).
    const ocena = p.demo ? demo.produkt(p.slug)?.ocena ?? null : null;
    return mapujProdukt(p, { brutto: c.brutto, zrodlo: c.zrodlo, demo: c.demo }, ocena);
  });
  let osprzet = prod.filter((p) => p.jestOsprzetem).map((p) => { const c = cena(p); return mapujOsprzet(p, c.brutto, c.demo); }).filter((o) => o != null);
  if (osprzet.length === 0 && trybDemo) osprzet = demo.osprzet;
  return zbudujKatalog({
    kategorie: kat.map((k) => mapujKategorie(k, meta.get(k.slug))),
    produkty,
    osprzet,
    atrybutyKategorii: Object.fromEntries(kat.map((k) => [k.slug, k.atrybuty.map(mapujAtrybut)])),
    zKodu: false,
  });
});
