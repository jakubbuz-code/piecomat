"use server";

import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { sprawdzKodSms, wyslijKodSms } from "@/lib/antyspam/sms";
import { dostarczZapytanie } from "@/lib/leady/przyjmij";
import { zaleznosciProdukcyjne } from "@/lib/leady/serwer";
import { potwierdzKlientowi } from "@/lib/zapytania/potwierdzenie";
import { zapiszZdarzenie } from "@/lib/sciezka/serwer";

export interface StanPotwierdzenia { blad?: string; info?: string }

async function zapytanieDoPotwierdzenia(numer: string) {
  const z = await db().zapytanie.findUnique({ where: { numer } });
  return z && z.status === "OCZEKUJE_NA_SMS" ? z : null;
}

export async function potwierdzKod(numer: string, _: StanPotwierdzenia | undefined, f: FormData): Promise<StanPotwierdzenia> {
  const z = await zapytanieDoPotwierdzenia(numer);
  if (!z) redirect(`/zapytanie/dziekujemy?numer=${numer}`);
  const kod = String(f.get("kod") ?? "").replace(/\D/g, "");
  if (kod.length !== 6) return { blad: "Kod ma 6 cyfr." };
  const w = await sprawdzKodSms(z.id, kod);
  if (!w.ok) return { blad: w.blad };
  const zal = zaleznosciProdukcyjne();
  const zap = await zal.magazyn.pobierzZapytanie(z.id);
  if (zap) await dostarczZapytanie(zap, zal);
  await zapiszZdarzenie("ZAPYTANIE", { kategoria: z.kategoria, wojewodztwo: z.wojewodztwo, przebieg: zap?.przebiegLejka, kanal: zap?.atrybucja?.kanal });
  const t = await potwierdzKlientowi(z);
  redirect(`/zapytanie/dziekujemy?numer=${numer}&t=${t}`);
}

export async function wyslijPonownie(numer: string, _: StanPotwierdzenia | undefined): Promise<StanPotwierdzenia> {
  const z = await zapytanieDoPotwierdzenia(numer);
  if (!z) return { blad: "To zapytanie nie wymaga potwierdzenia." };
  const w = await wyslijKodSms(z.id, z.telefon);
  return w.ok ? { info: "Wysłaliśmy nowy kod." } : { blad: w.blad };
}
