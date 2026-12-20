"use server";

import { odpowiedzNaPotwierdzenie } from "@/lib/centralka/potwierdzenieBaza";
import { bazaDostepna } from "@/lib/db";

export type StanPotwierdzenia = { ok?: string; blad?: string } | undefined;

/** Odpowiedź klienta – zapis tylko przyciskiem (samo otwarcie linku przez skaner poczty niczego nie zapisuje). */
export async function akcjaPotwierdz(token: string, _: StanPotwierdzenia, f: FormData): Promise<StanPotwierdzenia> {
  if (!bazaDostepna()) return { blad: "Usługa chwilowo niedostępna." };
  const odp = String(f.get("odp") ?? "");
  const w = await odpowiedzNaPotwierdzenie(token, odp);
  if (!w.ok) return { blad: w.blad };
  return { ok: odp === "tak_termin" || odp === "rozmawialismy" ? "Dziękujemy! Odpowiedź zapisana." : "Dziękujemy. Odpowiedź zapisana – sprawdzimy sprawę z firmą." };
}
