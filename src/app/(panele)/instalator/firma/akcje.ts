"use server";

import { revalidatePath } from "next/cache";
import { wymagajRoli } from "@/lib/sesja";
import { bazaDostepna } from "@/lib/db";
import { przygotujPlik } from "@/lib/pliki/serwer";
import { LIMIT_DOKUMENTU, TYPY_DOKUMENTOW } from "@/lib/pliki/sygnatury";
import { schematCertyfikatu, schematKontaktu } from "@/lib/instalatorzy/obszar";
import { dodajCertyfikat, zapiszKontakt } from "@/lib/instalatorzy/panel";

type Stan = { ok?: string; blad?: string } | undefined;

async function firma() {
  const s = await wymagajRoli("instalator");
  if (!bazaDostepna() || !s.instalatorId || !s.uid) return { blad: "Konto pokazowe – zmiany niedostępne." } as const;
  return { s, id: s.instalatorId } as const;
}

const tekst = (f: FormData, k: string) => (typeof f.get(k) === "string" ? (f.get(k) as string) : "");

/** Dane kontaktowe – nazwa firmy i NIP zmienia nadzór (po weryfikacji). */
export async function zapiszMojKontakt(_: Stan, f: FormData): Promise<Stan> {
  const k = await firma();
  if ("blad" in k) return { blad: k.blad };
  const w = schematKontaktu.safeParse({ osobaKontaktowa: tekst(f, "osobaKontaktowa"), telefon: tekst(f, "telefon"), email: tekst(f, "email").trim().toLowerCase(), adres: tekst(f, "adres") });
  if (!w.success) return { blad: w.error.issues[0]?.message ?? "Niepoprawne dane." };
  await zapiszKontakt(k.id, w.data, k.s.email);
  revalidatePath("/instalator/firma");
  return { ok: "Zapisano dane kontaktowe." };
}

export async function wyslijCertyfikat(_: Stan, f: FormData): Promise<Stan> {
  const k = await firma();
  if ("blad" in k) return { blad: k.blad };
  const w = schematCertyfikatu.safeParse({ rodzaj: tekst(f, "rodzaj"), nazwa: tekst(f, "nazwa"), wazneDo: tekst(f, "wazneDo") });
  if (!w.success) return { blad: w.error.issues[0]?.message ?? "Niepoprawne dane." };
  const plik = f.get("plik");
  if (!(plik instanceof File) || plik.size === 0) return { blad: "Dołącz plik (PDF, JPG lub PNG)." };
  const p = await przygotujPlik(plik, { dozwolone: TYPY_DOKUMENTOW, maksBajtow: LIMIT_DOKUMENTU });
  if (!p.ok) return { blad: p.blad };
  await dodajCertyfikat(k.id, w.data, p.plik, k.s.email);
  revalidatePath("/instalator", "layout");
  return { ok: "Dokument wysłany. Nadzór sprawdzi go przed uwzględnieniem." };
}
