"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { wymagajRoli } from "@/lib/sesja";
import { bazaDostepna } from "@/lib/db";
import type { StanAkcji } from "@/components/panel/portfel/FormularzAkcji";
import { anulujPlatnosc, potwierdzPlatnosc, rozpocznijDoladowanie } from "@/lib/portfel/serwer";
import { naGrosze } from "@/lib/portfel/ustawienia";

async function instalator() {
  const s = await wymagajRoli("instalator");
  if (!s.instalatorId || !bazaDostepna()) throw new Error("Brak powiązanej firmy albo bazy danych.");
  return s as typeof s & { instalatorId: string };
}

export async function doladuj(_: StanAkcji, f: FormData): Promise<StanAkcji> {
  const s = await instalator();
  const kwota = naGrosze(String(f.get("kwota") ?? ""));
  if (kwota == null || Number.isNaN(kwota) || kwota <= 0) return { blad: "Podaj kwotę doładowania, np. 100 albo 99,50." };
  const w = await rozpocznijDoladowanie(s.instalatorId, kwota, s.email);
  if (!w.ok) return { blad: w.blad };
  redirect(w.adres);
}

export async function zaplacTestowo(id: string, _: StanAkcji): Promise<StanAkcji> {
  const s = await instalator();
  const w = await potwierdzPlatnosc(id, s.instalatorId, s.email);
  if (!w.ok) return { blad: w.blad };
  revalidatePath("/instalator/portfel");
  redirect("/instalator/portfel?doladowano=1");
}

export async function anuluj(id: string, _: StanAkcji): Promise<StanAkcji> {
  const s = await instalator();
  const w = await anulujPlatnosc(id, s.instalatorId, s.email);
  if (!w.ok) return { blad: w.blad };
  redirect("/instalator/portfel");
}
