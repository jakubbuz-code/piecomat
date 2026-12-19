"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { bazaDostepna } from "@/lib/db";
import { wymagajRoli } from "@/lib/sesja";
import { utworzZamowienie, zmienStatusZamowienia } from "@/lib/hurtownie/zamowieniaSerwer";
import type { StanCennika } from "@/components/panel/cenniki/FormularzStawek";

const schematNowego = z.object({
  numer: z.string().trim().min(3, "Podaj numer zapytania (np. PCM-2026-00001).").max(40),
  hurtowniaId: z.string().min(1, "Wybierz hurtownię.").max(40),
});

export async function nowyZBom(_: StanCennika, f: FormData): Promise<StanCennika> {
  const s = await wymagajRoli("nadzor", "admin");
  if (!bazaDostepna()) return { blad: "Brak bazy danych." };
  const w = schematNowego.safeParse({ numer: f.get("numer"), hurtowniaId: f.get("hurtowniaId") });
  if (!w.success) return { blad: w.error.issues[0]?.message };
  const r = await utworzZamowienie({ numerZapytania: w.data.numer, hurtowniaId: w.data.hurtowniaId, sesja: s });
  if (!r.ok) return { blad: r.blad };
  revalidatePath("/panel/zamowienia");
  redirect(`/panel/zamowienia/${r.id}`);
}

const STATUSY = ["SZKIC", "DO_WYSLANIA", "WYSLANE", "POTWIERDZONE", "DOSTARCZONE", "ANULOWANE", "ZWROT", "REKLAMACJA"] as const;

export async function zmienStatus(id: string, na: (typeof STATUSY)[number], _: StanCennika, f: FormData): Promise<StanCennika> {
  const s = await wymagajRoli("nadzor", "admin");
  if (!bazaDostepna()) return { blad: "Brak bazy danych." };
  if (!STATUSY.includes(na)) return { blad: "Nieznany status." };
  const uwaga = String(f.get("uwaga") ?? "");
  const r = await zmienStatusZamowienia(id, na, s, uwaga);
  revalidatePath(`/panel/zamowienia/${id}`);
  return r.ok ? { ok: r.komunikat ?? "Zmieniono status." } : { blad: r.blad };
}
