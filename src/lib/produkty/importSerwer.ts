import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { ETYKIETY_KOMINOWE } from "@/lib/katalog/mapowanie";
import { RODZAJE_DOKUMENTOW } from "./dokumenty";
import { polaProduktu, type KategoriaImportu, type KontekstImportu, type RaportImportu } from "./import";

export const LIMIT_PLIKU_IMPORTU = 2 * 1024 * 1024;

/** Kategorie z definicjami atrybutów (do szablonów i walidacji). */
export async function kategorieImportu(): Promise<KategoriaImportu[]> {
  const k = await db().kategoria.findMany({ orderBy: [{ kolejnosc: "asc" }, { nazwa: "asc" }], include: { atrybuty: { orderBy: { klucz: "asc" } } } });
  return k.map((x) => ({ slug: x.slug, nazwa: x.nazwa, atrybuty: x.atrybuty.map((a) => ({ klucz: a.klucz, etykieta: a.etykieta, typ: a.typ, opcje: a.opcje ?? undefined })) }));
}

/** Stan bazy potrzebny do dopasowania wierszy pliku. */
export async function kontekstImportu(): Promise<KontekstImportu> {
  const [kategorie, produkty, producenci] = await Promise.all([
    kategorieImportu(),
    db().produkt.findMany({ select: { id: true, slug: true, ean: true, kodProducenta: true, model: true, demo: true, atrybuty: true, producent: { select: { nazwa: true } }, kategoria: { select: { slug: true } }, dokumenty: { select: { url: true } } } }),
    db().producent.findMany({ select: { nazwa: true } }),
  ]);
  return {
    kategorie,
    producenci: producenci.map((p) => p.nazwa),
    produkty: produkty.map((p) => ({
      id: p.id, slug: p.slug, ean: p.ean, kodProducenta: p.kodProducenta, model: p.model, demo: p.demo, producent: p.producent.nazwa, kategoria: p.kategoria.slug,
      dokumenty: p.dokumenty.map((d) => d.url), atrybuty: p.atrybuty && typeof p.atrybuty === "object" && !Array.isArray(p.atrybuty) ? (p.atrybuty as Record<string, unknown>) : null,
    })),
  };
}

/**
 * Zapis raportu do bazy w jednej transakcji: nowe produkty (z pustymi wymaganiami kominowymi „do weryfikacji”),
 * aktualizacje, dokumenty (karta techniczna / DTR, bez duplikatów URL) i wpis w logu audytu.
 * Wiersze z błędami są pomijane – reszta się importuje.
 */
export async function zapiszImport(raport: RaportImportu, ctx: KontekstImportu, kto: { uid?: string; email: string }, plik: string) {
  const kategorie = new Map((await db().kategoria.findMany({ select: { id: true, slug: true } })).map((k) => [k.slug, k.id]));
  const istniejace = new Map(ctx.produkty.map((p) => [p.id, p]));
  const wynik = await db().$transaction(async (tx) => {
    const producenci = new Map<string, string>();
    const producentId = async (nazwa: string) => {
      const z = producenci.get(nazwa);
      if (z) return z;
      const p = await tx.producent.upsert({ where: { nazwa }, update: {}, create: { nazwa } });
      producenci.set(nazwa, p.id);
      return p.id;
    };
    const utworzone: string[] = [], zaktualizowane: string[] = [];
    for (const poz of [...raport.nowe, ...raport.aktualizowane]) {
      const d = poz.dane;
      const kategoriaId = kategorie.get(d.kategoria);
      if (!kategoriaId) continue;
      const stary = poz.produktId ? istniejace.get(poz.produktId) : undefined;
      // zmiana kategorii: atrybuty starej kategorii nie przechodzą do nowej
      const pola = polaProduktu(poz, stary && stary.kategoria === d.kategoria ? stary.atrybuty : null) as Prisma.ProduktUncheckedUpdateInput;
      const wspolne = { ...pola, atrybuty: pola.atrybuty as Prisma.InputJsonValue, model: d.model, producentId: await producentId(d.producent), kategoriaId };
      let id: string;
      if (poz.akcja === "nowy") {
        const p = await tx.produkt.create({
          data: { ...(wspolne as Prisma.ProduktUncheckedCreateInput), slug: poz.slug, jestOsprzetem: false, wymaganiaKominowe: { create: Object.keys(ETYKIETY_KOMINOWE).map((klucz) => ({ klucz })) } },
        });
        id = p.id; utworzone.push(poz.slug);
      } else {
        id = poz.produktId!;
        await tx.produkt.update({ where: { id }, data: wspolne });
        zaktualizowane.push(poz.slug);
      }
      const znane = new Set(stary?.dokumenty ?? []);
      const nowe = d.dokumenty.filter((x) => !znane.has(x.url));
      if (nowe.length) await tx.dokument.createMany({ data: nowe.map((x) => ({ produktId: id, rodzaj: x.rodzaj, nazwa: RODZAJE_DOKUMENTOW[x.rodzaj], url: x.url })) });
    }
    await tx.logAudytu.create({
      data: {
        akcja: "produkt.import", obiekt: "Produkt", uzytkownikId: kto.uid ?? null,
        zmiany: { kto: kto.email, plik, nowe: utworzone, aktualizowane: zaktualizowane, bledy: raport.bledy.length, wierszeZBledami: raport.bledy.map((b) => b.wiersz) } as Prisma.InputJsonValue,
      },
    });
    return { utworzone: utworzone.length, zaktualizowane: zaktualizowane.length };
  }, { timeout: 120_000, maxWait: 10_000 });
  return wynik;
}
