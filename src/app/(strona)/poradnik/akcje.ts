"use server";

import { z } from "zod";

export interface StanPoradnika { ok?: boolean; blad?: string; komunikat?: string; email?: string }

const schemat = z.object({ email: z.email("Podaj poprawny adres e-mail.").max(120) });

export async function pobierzPoradnik(_: StanPoradnika | undefined, f: FormData): Promise<StanPoradnika> {
  if (typeof f.get("strona") === "string" && f.get("strona") !== "") return { ok: true, komunikat: "Dziękujemy." };
  const email = typeof f.get("email") === "string" ? (f.get("email") as string).trim() : "";
  const w = schemat.safeParse({ email });
  if (!w.success) return { blad: w.error.issues[0]?.message ?? "Niepoprawny adres e-mail.", email };
  // Demo: nic nie zapisujemy ani nie wysyłamy. Zgoda marketingowa (f.get("zgodaMarketing")) trafi do logu zgód w fazie B.
  return { ok: true, email, komunikat: "Wersja pokazowa: poradnik nie został wysłany, a adres nie został zapisany. W wersji docelowej PDF przyjdzie na ten adres." };
}
