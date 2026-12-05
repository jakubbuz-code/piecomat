"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { wymagajRoli } from "@/lib/sesja";
import { slugProduktu } from "@/lib/produkty/nowy";

export type Stan = { ok?: string; blad?: string } | undefined;
const t = (f: FormData, k: string) => { const v = f.get(k); return typeof v === "string" ? v.trim() : ""; };

const audyt = (kto: string, akcja: string, obiektId: string, zmiany: Record<string, unknown>) =>
  db().logAudytu.create({ data: { akcja, obiekt: "Kategoria", obiektId, zmiany: { kto, ...zmiany } as object } });

const odswiez = () => { revalidatePath("/panel/kategorie"); revalidatePath("/porownaj"); revalidatePath("/dobor/wynik"); };

/** Poziom A/B i sprzedaż bez montażu (sekcja 4, 8) – przełączenie bez zmiany kodu. */
export async function zapiszKategorie(slug: string, _: Stan, f: FormData): Promise<Stan> {
  const s = await wymagajRoli("admin", "nadzor");
  const poziom = t(f, "poziom");
  if (poziom !== "A" && poziom !== "B") return { blad: "Poziom A albo B." };
  const sprzedazBezMontazu = t(f, "bezMontazu") === "tak";
  const k = await db().kategoria.update({ where: { slug }, data: { poziom, sprzedazBezMontazu } });
  await audyt(s.email, "kategoria.zmiana", k.id, { poziom, sprzedazBezMontazu });
  odswiez();
  return { ok: "Zapisano" };
}

export async function dodajKategorie(_: Stan, f: FormData): Promise<Stan> {
  const s = await wymagajRoli("admin", "nadzor");
  const nazwa = t(f, "nazwa");
  if (nazwa.length < 3 || nazwa.length > 80) return { blad: "Nazwa: 3–80 znaków." };
  const slug = slugProduktu(nazwa, "").replace(/-$/, "");
  if (await db().kategoria.findUnique({ where: { slug } })) return { blad: "Taka kategoria już istnieje." };
  const k = await db().kategoria.create({ data: { slug, nazwa, poziom: "B", kolejnosc: 100 } });
  await audyt(s.email, "kategoria.dodanie", k.id, { nazwa, slug });
  odswiez();
  return { ok: `Dodano kategorię „${nazwa}” (poziom B – ankieta i wycena po kontakcie).` };
}

const schematAtrybutu = z.object({
  klucz: z.string().regex(/^[a-zA-Z][a-zA-Z0-9]{1,30}$/, "Klucz: litery i cyfry, bez spacji (np. scop35)."),
  etykieta: z.string().min(2, "Podaj etykietę.").max(80),
  jednostka: z.string().max(12),
  typ: z.enum(["liczba", "tekst", "tak_nie", "lista"]),
  kierunek: z.enum(["", "wiecej_lepiej", "mniej_lepiej"]),
});

/** Definicja atrybutu kategorii (sekcja 5) – wartości wpisuje się w produkcie, tylko z dokumentów producenta. */
export async function dodajAtrybut(slug: string, _: Stan, f: FormData): Promise<Stan> {
  const s = await wymagajRoli("admin", "nadzor");
  const w = schematAtrybutu.safeParse({ klucz: t(f, "klucz"), etykieta: t(f, "etykieta"), jednostka: t(f, "jednostka"), typ: t(f, "typ"), kierunek: t(f, "kierunek") });
  if (!w.success) return { blad: w.error.issues[0]?.message };
  const k = await db().kategoria.findUnique({ where: { slug } });
  if (!k) return { blad: "Nie ma takiej kategorii." };
  if (await db().definicjaAtrybutu.findUnique({ where: { kategoriaId_klucz: { kategoriaId: k.id, klucz: w.data.klucz } } })) return { blad: "Ten klucz już istnieje w kategorii." };
  await db().definicjaAtrybutu.create({ data: { kategoriaId: k.id, klucz: w.data.klucz, etykieta: w.data.etykieta, jednostka: w.data.jednostka || null, typ: w.data.typ, kierunek: w.data.kierunek || null } });
  await audyt(s.email, "kategoria.atrybut", k.id, w.data);
  odswiez();
  return { ok: "Dodano atrybut." };
}
