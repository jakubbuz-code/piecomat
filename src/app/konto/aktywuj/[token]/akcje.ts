"use server";

import { redirect } from "next/navigation";
import { aktywujKonto } from "@/lib/instalatorzy/serwer";

export async function akcjaAktywacji(token: string, _: { blad: string } | undefined, f: FormData) {
  const w = await aktywujKonto(token, String(f.get("haslo") ?? ""), String(f.get("haslo2") ?? ""));
  if (!w.ok) return { blad: w.blad };
  redirect("/logowanie?aktywowano=1");
}
