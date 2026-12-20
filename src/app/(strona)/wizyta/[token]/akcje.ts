"use server";

import { odpowiedzOWizyte } from "@/lib/centralka/pomostoweBaza";
import { bazaDostepna } from "@/lib/db";

export type StanWizyty = { ok?: string; blad?: string } | undefined;

/** Odpowiedź klienta „Czy instalator był?” – zapis przez przycisk (nie przez samo otwarcie linku, które robią skanery poczty). */
export async function akcjaWizyta(token: string, _: StanWizyty, f: FormData): Promise<StanWizyty> {
  if (!bazaDostepna()) return { blad: "Usługa chwilowo niedostępna." };
  const odp = String(f.get("odp") ?? "");
  if (odp !== "tak" && odp !== "nie") return { blad: "Wybierz odpowiedź." };
  const w = await odpowiedzOWizyte(token, odp === "tak");
  if (!w.ok) return { blad: w.blad };
  return { ok: odp === "tak" ? "Dziękujemy! Zapisaliśmy, że instalator był." : "Dziękujemy. Zapisaliśmy, że wizyty nie było – sprawdzimy to z firmą." };
}
