"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { wymagajRoli } from "@/lib/sesja";
import { db } from "@/lib/db";
import { oznaczNipSprawdzony, wyslijLinkAktywacyjny, zmienStatusKonta } from "@/lib/instalatorzy/serwer";
import { ocenPlik } from "@/lib/pliki/serwer";

export type Stan = { ok?: string; blad?: string } | undefined;

const tekst = (f: FormData, k: string) => (typeof f.get(k) === "string" ? (f.get(k) as string) : "");
const odswiez = (id: string) => { revalidatePath("/panel/instalatorzy"); revalidatePath(`/panel/instalatorzy/${id}`); };

export async function akcjaNip(id: string, _: Stan, f: FormData): Promise<Stan> {
  const s = await wymagajRoli("nadzor", "admin");
  const w = await oznaczNipSprawdzony(id, s.email, tekst(f, "notatka"));
  if (!w.ok) return { blad: w.blad };
  odswiez(id);
  return { ok: "NIP oznaczony jako sprawdzony." };
}

const statusy = z.enum(["AKTYWNY", "ODRZUCONY", "ZAWIESZONY", "ZGLOSZONY"]);

export async function akcjaStatusKonta(id: string, _: Stan, f: FormData): Promise<Stan> {
  const s = await wymagajRoli("nadzor", "admin");
  const st = statusy.safeParse(tekst(f, "status"));
  if (!st.success) return { blad: "Wybierz decyzję." };
  const w = await zmienStatusKonta(id, st.data, s.email, tekst(f, "powod").slice(0, 1000) || null);
  if (!w.ok) return { blad: w.blad };
  odswiez(id);
  return { ok: st.data === "AKTYWNY" ? "Konto aktywne. Link do ustawienia hasła wysłano do firmy (w skrzynce nadawczej token jest ukryty)." : "Zapisano status." };
}

/**
 * Nowy jednorazowy link. Konto bez hasła → link aktywacyjny. Konto z hasłem → link do zmiany hasła (cel „haslo”),
 * tylko po zaznaczeniu potwierdzenia przez nadzór (np. po sprawdzeniu, że prośba pochodzi od firmy).
 */
export async function akcjaLinkAktywacyjny(id: string, _: Stan, f: FormData): Promise<Stan> {
  const s = await wymagajRoli("nadzor", "admin");
  const inst = await db().instalator.findUnique({ where: { id }, include: { uzytkownicy: true } });
  const u = inst?.uzytkownicy.find((x) => !x.hasloHash) ?? inst?.uzytkownicy[0];
  if (!inst || !u || inst.statusKonta !== "AKTYWNY") return { blad: "Link wysyła się tylko dla aktywnej firmy z kontem." };
  const zmianaHasla = !!u.hasloHash;
  if (zmianaHasla && tekst(f, "potwierdz") !== "tak") {
    return { blad: "Konto ma już hasło. Zaznacz potwierdzenie, że firma prosiła o zmianę hasła (tożsamość sprawdzona)." };
  }
  await wyslijLinkAktywacyjny(u.id, inst.nazwa, s.email, zmianaHasla ? "haslo" : "aktywacja");
  odswiez(id);
  return { ok: zmianaHasla ? "Wysłano link do zmiany hasła (poprzednie linki przestały działać)." : "Wysłano nowy link aktywacyjny (poprzednie przestały działać)." };
}

export async function akcjaOcenDokument(instalatorId: string, plikId: string, _: Stan, f: FormData): Promise<Stan> {
  const s = await wymagajRoli("nadzor", "admin");
  const st = z.enum(["ZIELONY", "CZERWONY"]).safeParse(tekst(f, "status"));
  if (!st.success) return { blad: "Wybierz ocenę." };
  const w = await ocenPlik(plikId, st.data, s, tekst(f, "notatka") || null);
  if (!w.ok) return { blad: w.blad };
  odswiez(instalatorId);
  return { ok: "Zapisano." };
}
