"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { wymagajRoli } from "@/lib/sesja";
import { adresKlienta } from "@/lib/ip";
import { akceptujUmowe } from "@/lib/zgody/umowa";

export type Stan = { ok?: string; blad?: string } | undefined;

export async function zaakceptujUmowe(_: Stan, f: FormData): Promise<Stan> {
  const s = await wymagajRoli("instalator");
  if (!s.instalatorId) return { blad: "Konto bez przypisanej firmy." };
  if (f.get("akceptuje") !== "tak") return { blad: "Zaznacz, że przeczytałeś i akceptujesz umowę." };
  const w = await akceptujUmowe({ instalatorId: s.instalatorId, trescId: String(f.get("trescId") ?? ""), uzytkownik: s.email, ip: adresKlienta(await headers()) });
  if (!w.ok) return { blad: w.blad };
  revalidatePath("/instalator", "layout");
  return { ok: "Dziękujemy – akceptacja zapisana." };
}
