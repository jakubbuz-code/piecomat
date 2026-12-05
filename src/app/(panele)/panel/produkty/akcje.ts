"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { wymagajRoli } from "@/lib/sesja";
import { schematNowegoProduktu, slugProduktu } from "@/lib/produkty/nowy";
import { ETYKIETY_KOMINOWE } from "@/lib/katalog/mapowanie";

export type Stan = { ok?: string; blad?: string } | undefined;
const t = (f: FormData, k: string) => { const v = f.get(k); return typeof v === "string" ? v : ""; };

/** Dodanie produktu (sekcja 5): tylko nazwa i kategoria; wymagania kominowe puste („do weryfikacji”), status „do weryfikacji”. */
export async function dodajProdukt(_: Stan, f: FormData): Promise<Stan> {
  const s = await wymagajRoli("admin", "nadzor");
  const w = schematNowegoProduktu.safeParse({ producent: t(f, "producent"), model: t(f, "model"), kategoria: t(f, "kategoria"), osprzet: t(f, "osprzet") === "tak", rodzaj: t(f, "rodzaj"), klasa: t(f, "klasa"), pojemnoscL: t(f, "pojemnoscL"), jednostka: t(f, "jednostka") });
  if (!w.success) return { blad: w.error.issues[0]?.message ?? "Popraw formularz." };
  const d = w.data;
  const kat = await db().kategoria.findUnique({ where: { slug: d.kategoria } });
  if (!kat) return { blad: "Nie ma takiej kategorii." };
  const slug = slugProduktu(d.producent, d.model);
  if (!slug || (await db().produkt.findUnique({ where: { slug } }))) return { blad: "Produkt o tej nazwie już istnieje." };
  const producent = await db().producent.upsert({ where: { nazwa: d.producent }, update: {}, create: { nazwa: d.producent } });
  const p = await db().produkt.create({
    data: {
      slug, model: d.model, producentId: producent.id, kategoriaId: kat.id, jestOsprzetem: d.osprzet, klasa: d.klasa, atrybuty: d.atrybuty ?? undefined,
      wymaganiaKominowe: d.osprzet ? undefined : { create: Object.keys(ETYKIETY_KOMINOWE).map((klucz) => ({ klucz })) },
    },
  });
  await db().logAudytu.create({ data: { akcja: "produkt.dodanie", obiekt: "Produkt", obiektId: p.id, zmiany: { kto: s.email, producent: d.producent, model: d.model, kategoria: d.kategoria, osprzet: d.osprzet } } });
  revalidatePath("/panel/produkty");
  redirect(`/panel/produkty/${slug}`);
}
