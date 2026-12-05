"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { wymagajRoli } from "@/lib/sesja";
import { db } from "@/lib/db";
import { anonimizujOsobe, KLUCZ_RETENCJI } from "@/lib/rodo/serwer";
import { sprawdzRetencje, type UstawieniaRetencji } from "@/lib/rodo/retencja";

export type Stan = { ok?: string; blad?: string; podstawa?: string } | undefined;

export async function usunDaneOsoby(q: string, _: Stan, f: FormData): Promise<Stan> {
  const s = await wymagajRoli("nadzor", "admin");
  const podstawa = String(f.get("podstawa") ?? "").trim();
  if (podstawa.length < 5) return { blad: "Wpisz podstawę (np. „żądanie e-mailem z 5.12.2026”).", podstawa };
  if (f.get("potwierdzam") !== "on") return { blad: "Zaznacz potwierdzenie – tej operacji nie da się cofnąć.", podstawa };
  const w = await anonimizujOsobe(q, s.email, podstawa);
  revalidatePath("/panel/rodo");
  // Po anonimizacji wyszukiwanie po telefonie nic już nie znajdzie – wynik pokazujemy na czystej stronie.
  redirect(`/panel/rodo?usunieto=${encodeURIComponent(w.numery.join(","))}&odbiorcy=${encodeURIComponent(w.odbiorcy.join(","))}`);
}

const liczba = (v: FormDataEntryValue | null) => (v == null || String(v).trim() === "" ? null : Number(v));

export async function zapiszRetencje(_: Stan, f: FormData): Promise<Stan> {
  const s = await wymagajRoli("nadzor", "admin");
  const u: UstawieniaRetencji = { zapytaniaMies: liczba(f.get("zapytaniaMies")), dostarczeniaMies: liczba(f.get("dostarczeniaMies")), kodySmsDni: liczba(f.get("kodySmsDni")), emaileMies: liczba(f.get("emaileMies")), poradnikMies: liczba(f.get("poradnikMies")) };
  const b = sprawdzRetencje(u);
  if (b) return { blad: b };
  await db().$transaction([
    db().konfiguracja.upsert({ where: { klucz: KLUCZ_RETENCJI }, update: { wartosc: { ...u }, zatwierdzil: s.email }, create: { klucz: KLUCZ_RETENCJI, wartosc: { ...u }, zatwierdzil: s.email } }),
    db().logAudytu.create({ data: { akcja: "konfiguracja.retencja", obiekt: "Konfiguracja", obiektId: KLUCZ_RETENCJI, zmiany: { kto: s.email, ...u } } }),
  ]);
  revalidatePath("/panel/rodo");
  return { ok: "Zapisano. Usuwanie działa w zadaniu cyklicznym (cron)." };
}
