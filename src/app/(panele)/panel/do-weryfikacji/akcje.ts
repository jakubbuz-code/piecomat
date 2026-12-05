"use server";

import { revalidatePath } from "next/cache";
import { wymagajRoli } from "@/lib/sesja";
import { bazaDostepna } from "@/lib/db";
import { rozpatrzUwage } from "@/lib/system/serwer";

/** Nadzór oznacza wynik kontroli jako rozpatrzony (po poprawieniu karty produktu albo stwierdzeniu, że zmiana nie wymaga działań). */
export async function rozpatrz(id: string, f: FormData) {
  const s = await wymagajRoli("nadzor", "admin");
  if (!bazaDostepna()) return;
  await rozpatrzUwage(id, s.email, String(f.get("notatka") ?? "").trim().slice(0, 500));
  revalidatePath("/panel/do-weryfikacji");
}
