"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { wymagajRoli } from "@/lib/sesja";
import { rodzajTresci } from "@/lib/zgody/rodzaje";
import { opublikujWersje } from "@/lib/zgody/serwer";
import { polnocWarszawy } from "@/lib/strefaCzasowa";

export type Stan = { ok?: string; blad?: string } | undefined;
const MAKS_PLIKU = 200 * 1024;

const schemat = z.object({
  tytul: z.string().trim().min(3, "Podaj tytuł.").max(200),
  tresc: z.string().trim().min(10, "Treść jest za krótka.").max(100_000, "Treść jest za długa (maks. 100 000 znaków)."),
  obowiazujeOd: z.string().trim().refine((v) => v === "" || polnocWarszawy(v) != null, "Data w formacie RRRR-MM-DD."),
});

/** Nowa wersja treści zgody lub umowy (tylko admin). Treść z pola albo z pliku .txt / .md (UTF-8). */
export async function opublikujTresc(rodzaj: string, _: Stan, f: FormData): Promise<Stan> {
  const s = await wymagajRoli("admin");
  if (!rodzajTresci(rodzaj)) return { blad: "Nieznany rodzaj treści." };
  let tresc = typeof f.get("tresc") === "string" ? (f.get("tresc") as string) : "";
  const plik = f.get("plik");
  if (plik instanceof File && plik.size > 0) {
    if (plik.size > MAKS_PLIKU) return { blad: "Plik większy niż 200 KB." };
    if (!/\.(txt|md)$/i.test(plik.name)) return { blad: "Plik: .txt albo .md (zwykły tekst UTF-8)." };
    tresc = await plik.text();
  }
  const w = schemat.safeParse({ tytul: f.get("tytul") ?? "", tresc, obowiazujeOd: f.get("obowiazujeOd") ?? "" });
  if (!w.success) return { blad: w.error.issues[0]?.message };
  // Data obowiązywania: początek dnia w Polsce; brak = od teraz.
  const od = w.data.obowiazujeOd ? polnocWarszawy(w.data.obowiazujeOd)! : new Date();
  const t = await opublikujWersje(rodzaj, { tytul: w.data.tytul, tresc: w.data.tresc, obowiazujeOd: od, autor: s.email });
  await db().logAudytu.create({ data: { akcja: "tresc_prawna.publikacja", obiekt: "TrescPrawna", obiektId: t.id, zmiany: { kto: s.email, rodzaj, wersja: t.wersja } } });
  revalidatePath("/panel/tresci-prawne");
  return { ok: `Opublikowano wersję ${t.wersja}.` };
}
