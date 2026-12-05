"use server";

import { revalidatePath } from "next/cache";
import { wymagajRoli } from "@/lib/sesja";
import { rozpatrzZgloszenie } from "@/lib/zapytania/obsluga";

export type Stan = { ok?: string; blad?: string } | undefined;

export async function rozpatrz(id: string, _: Stan, f: FormData): Promise<Stan> {
  const s = await wymagajRoli("nadzor", "admin");
  const decyzja = String(f.get("decyzja") ?? "");
  if (decyzja !== "UZNANE" && decyzja !== "ODRZUCONE") return { blad: "Wybierz decyzję." };
  const w = await rozpatrzZgloszenie(id, decyzja, String(f.get("uzasadnienie") ?? ""), s.email);
  if (!w.ok) return { blad: w.blad };
  revalidatePath("/panel/zgloszenia");
  revalidatePath("/panel/portfel");
  return { ok: decyzja === "UZNANE" ? "Zgłoszenie uznane. Pobrana opłata (jeśli była) wróciła do portfela instalatora." : "Zgłoszenie nieuznane." };
}
