"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { wymagajRoli } from "@/lib/sesja";
import { bazaDostepna } from "@/lib/db";
import { STATUSY_PRACY } from "@/lib/zapytania/przejscia";
import { zglosNiepoprawne, zmienStatus } from "@/lib/zapytania/obsluga";

export type Stan = { ok?: string; blad?: string } | undefined;

const DOZWOLONE = ["PRZYJETE", "ODRZUCONE", ...STATUSY_PRACY] as const;

async function instalator() {
  const s = await wymagajRoli("instalator");
  if (!s.instalatorId || !bazaDostepna()) throw new Error("Brak powiązanej firmy albo bazy danych.");
  return s as typeof s & { instalatorId: string };
}

export async function akcjaStatus(numer: string, _: Stan, f: FormData): Promise<Stan> {
  const s = await instalator();
  const status = String(f.get("status") ?? "");
  if (!(DOZWOLONE as readonly string[]).includes(status)) return { blad: "Wybierz status." };
  const powod = String(f.get("powod") ?? "").trim() || undefined;
  const w = await zmienStatus(s.instalatorId, numer, status as (typeof DOZWOLONE)[number], s.email, powod);
  if (!w.ok) return { blad: w.blad };
  revalidatePath("/instalator");
  // Odrzucone zapytanie przestaje być przypisane do firmy, więc wracamy do skrzynki.
  if (status === "ODRZUCONE") redirect(`/instalator?odrzucono=${encodeURIComponent(numer)}`);
  revalidatePath(`/instalator/zapytania/${numer}`);
  return { ok: "Zapisano status." };
}

export async function akcjaZglos(numer: string, _: Stan, f: FormData): Promise<Stan> {
  const s = await instalator();
  const w = await zglosNiepoprawne(s.instalatorId, numer, String(f.get("powod") ?? ""), String(f.get("opis") ?? ""), s.email);
  if (!w.ok) return { blad: w.blad };
  revalidatePath(`/instalator/zapytania/${numer}`);
  return { ok: "Zgłoszenie wysłane. Nadzór je rozpatrzy, a decyzję zobaczysz przy zapytaniu." };
}
