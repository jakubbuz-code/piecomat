"use server";

import { revalidatePath } from "next/cache";
import { wymagajRoli } from "@/lib/sesja";
import { bazaDostepna, db } from "@/lib/db";
import { zaszyfruj } from "@/lib/sekrety";
import type { StanAkcji } from "@/components/panel/portfel/FormularzAkcji";
import { ofertaZFormularza } from "@/lib/oferty/walidacja";
import { trybDemo } from "@/lib/portfel/tryb";

async function nadzor() {
  const s = await wymagajRoli("nadzor", "admin");
  if (!bazaDostepna()) throw new Error("Brak bazy danych.");
  return s;
}

/** Zapis kategorii oferty (nowa albo istniejąca). Sekret webhooka: tylko zapis (zaszyfrowany), puste pole = bez zmian. */
export async function zapiszOferte(id: string | null, _: StanAkcji, f: FormData): Promise<StanAkcji> {
  const s = await nadzor();
  const w = ofertaZFormularza(f);
  if (!w.success) return { blad: w.error.issues[0]?.message ?? "Niepoprawne dane." };
  const sekretJawny = String(f.get("sekret") ?? "").trim();
  if (sekretJawny && sekretJawny.length < 16) return { blad: "Sekret webhooka: min. 16 znaków." };
  const sekret = sekretJawny ? { sekret: zaszyfruj(sekretJawny) } : {};
  const kolizja = await db().kategoriaOferty.findUnique({ where: { slug: w.data.slug } });
  if (kolizja && kolizja.id !== id) return { blad: "Oferta o takim identyfikatorze już istnieje." };
  await db().$transaction(async (tx) => {
    const o = id
      ? await tx.kategoriaOferty.update({ where: { id }, data: { ...w.data, ...sekret } })
      : await tx.kategoriaOferty.create({ data: { ...w.data, ...sekret, demo: trybDemo() } });
    await tx.logAudytu.create({ data: { akcja: id ? "oferta.edycja" : "oferta.utworzenie", obiekt: "KategoriaOferty", obiektId: o.id, zmiany: { kto: s.email, ...w.data, sekret: sekretJawny ? "[zmieniony]" : "[bez zmian]" } } });
  });
  revalidatePath("/panel/oferty");
  return { ok: "Zapisano." };
}
