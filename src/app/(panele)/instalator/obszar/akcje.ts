"use server";

import { revalidatePath } from "next/cache";
import { wymagajRoli } from "@/lib/sesja";
import { bazaDostepna, db } from "@/lib/db";
import { obszarZFormularza } from "@/lib/instalatorzy/obszar";
import { ustawWstrzymanie, zapiszObszar } from "@/lib/instalatorzy/panel";

type Stan = { ok?: string; blad?: string } | undefined;

/** Firma zawsze z sesji – instalator zmienia wyłącznie własny obszar i kategorie. */
async function firma() {
  const s = await wymagajRoli("instalator");
  if (!bazaDostepna() || !s.instalatorId || !s.uid) return { blad: "Konto pokazowe – zmiany niedostępne." } as const;
  return { s, id: s.instalatorId } as const;
}

export async function zapiszMojObszar(_: Stan, f: FormData): Promise<Stan> {
  const k = await firma();
  if ("blad" in k) return { blad: k.blad };
  const [woj, kat] = await Promise.all([db().wojewodztwo.findMany({ select: { id: true } }), db().kategoria.findMany({ select: { slug: true } })]);
  const w = obszarZFormularza(f, { wojewodztwa: woj.map((x) => x.id), kategorie: kat.map((x) => x.slug) });
  if (!w.ok) return { blad: w.blad };
  await zapiszObszar(k.id, w.dane, k.s.email);
  revalidatePath("/instalator/obszar");
  return { ok: "Zapisano obszar i kategorie." };
}

export async function przelaczWstrzymanie(_: Stan, f: FormData): Promise<Stan> {
  const k = await firma();
  if ("blad" in k) return { blad: k.blad };
  const wstrzymany = f.get("wstrzymany") === "tak";
  await ustawWstrzymanie(k.id, wstrzymany, k.s.email);
  revalidatePath("/instalator/obszar");
  return { ok: wstrzymany ? "Przyjmowanie nowych zapytań wstrzymane." : "Przyjmowanie zapytań wznowione." };
}
