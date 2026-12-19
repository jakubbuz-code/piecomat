"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { wymagajRoli } from "@/lib/sesja";
import { schematDokumentu, schematGrafiki, schematLicencji, schematProducenta } from "@/lib/produkty/dokumenty";

export type Stan = { ok?: string; blad?: string } | undefined;
const t = (f: FormData, k: string) => { const v = f.get(k); return typeof v === "string" ? v : ""; };
const audyt = (kto: string, akcja: string, obiekt: string, obiektId: string, zmiany: Record<string, unknown>) =>
  db().logAudytu.create({ data: { akcja, obiekt, obiektId, zmiany: { kto, ...zmiany } as object } });

const odswiezProdukt = async (produktId: string | null) => {
  revalidatePath("/panel/producenci");
  if (!produktId) return;
  const p = await db().produkt.findUnique({ where: { id: produktId }, select: { slug: true } });
  if (p) { revalidatePath(`/panel/produkty/${p.slug}`); revalidatePath(`/produkty/${p.slug}`); }
};

/** Licencje producenta na zdjęcia i schematy + notatka o zgodzie (sekcja 5b). Zmiany statusu zatwierdza nadzór. */
export async function zapiszProducenta(id: string, _: Stan, f: FormData): Promise<Stan> {
  const s = await wymagajRoli("nadzor", "admin");
  const w = schematProducenta.safeParse({ strona: t(f, "strona"), licencjaZdjec: t(f, "licencjaZdjec"), licencjaSchematow: t(f, "licencjaSchematow"), notatkaZgody: t(f, "notatkaZgody") });
  if (!w.success) return { blad: w.error.issues[0]?.message };
  await db().producent.update({ where: { id }, data: w.data });
  await audyt(s.email, "producent.licencje", "Producent", id, w.data);
  revalidatePath("/panel/producenci");
  return { ok: "Zapisano" };
}

/** Status licencji grafiki: dopiero „zielony” (z notatką o zgodzie) publikuje zdjęcie na stronie. */
export async function zmienLicencjeGrafiki(id: string, _: Stan, f: FormData): Promise<Stan> {
  const s = await wymagajRoli("nadzor", "admin");
  const w = schematLicencji.safeParse({ licencja: t(f, "licencja"), notatka: t(f, "notatka") });
  if (!w.success) return { blad: w.error.issues[0]?.message };
  const g = await db().grafika.update({ where: { id }, data: { licencja: w.data.licencja, notatka: w.data.notatka, data: new Date() } });
  await audyt(s.email, "grafika.licencja", "Grafika", id, w.data);
  await odswiezProdukt(g.produktId);
  return { ok: w.data.licencja === "ZIELONY" ? "Zatwierdzono – grafika jest publiczna." : "Zapisano – grafika niepubliczna." };
}

/** Nowa grafika zawsze ze statusem „czerwony” – publikacja dopiero po zatwierdzeniu licencji. */
export async function dodajGrafike(produktId: string, _: Stan, f: FormData): Promise<Stan> {
  const s = await wymagajRoli("nadzor", "admin");
  const w = schematGrafiki.safeParse({ url: t(f, "url"), wlasciciel: t(f, "wlasciciel"), notatka: t(f, "notatka") });
  if (!w.success) return { blad: w.error.issues[0]?.message };
  const g = await db().grafika.create({ data: { produktId, ...w.data, licencja: "CZERWONY" } });
  await audyt(s.email, "grafika.dodanie", "Grafika", g.id, { produktId, url: w.data.url });
  await odswiezProdukt(produktId);
  return { ok: "Dodano grafikę (status czerwony – zatwierdź licencję w „Producenci i licencje”)." };
}

export async function dodajDokument(produktId: string, _: Stan, f: FormData): Promise<Stan> {
  const s = await wymagajRoli("nadzor", "admin");
  const w = schematDokumentu.safeParse({ rodzaj: t(f, "rodzaj"), nazwa: t(f, "nazwa"), url: t(f, "url"), data: t(f, "data") });
  if (!w.success) return { blad: w.error.issues[0]?.message };
  const d = await db().dokument.create({ data: { produktId, ...w.data, pobrano: new Date() } });
  await audyt(s.email, "dokument.dodanie", "Dokument", d.id, { produktId, rodzaj: w.data.rodzaj, url: w.data.url });
  await odswiezProdukt(produktId);
  return { ok: "Dodano dokument." };
}

export async function usunDokument(id: string, _: Stan, _f: FormData): Promise<Stan> {
  const s = await wymagajRoli("nadzor", "admin");
  const d = await db().dokument.delete({ where: { id } });
  await audyt(s.email, "dokument.usuniecie", "Dokument", id, { produktId: d.produktId, url: d.url });
  await odswiezProdukt(d.produktId);
  return { ok: "Usunięto." };
}
