"use server";

import { revalidatePath } from "next/cache";
import { wymagajRoli } from "@/lib/sesja";
import { db } from "@/lib/db";
import { parsujPlikKodow } from "@/lib/regiony/kody";
import { importujKody } from "@/lib/regiony/serwer";

export type Stan = { ok?: string; blad?: string } | undefined;

const MAKS_BAJTOW = 20 * 1024 * 1024;

export async function importujPlikKodow(_: Stan, f: FormData): Promise<Stan> {
  const s = await wymagajRoli("admin", "nadzor");
  const plik = f.get("plik");
  if (!(plik instanceof File) || plik.size === 0) return { blad: "Wybierz plik CSV." };
  if (plik.size > MAKS_BAJTOW) return { blad: "Plik większy niż 20 MB – podziel go na części." };
  const { wiersze, bledy } = parsujPlikKodow(await plik.text());
  if (wiersze.length === 0) return { blad: `Brak poprawnych wierszy. ${bledy.slice(0, 5).map((b) => `Wiersz ${b.wiersz}: ${b.blad}`).join(" ")}` };
  const w = await importujKody(wiersze, bledy);
  await db().logAudytu.create({ data: { akcja: "regiony.import_kodow", obiekt: "KodPocztowy", obiektId: plik.name.slice(0, 100), zmiany: { kto: s.email, zapisano: w.zapisano, gminy: w.gminy, powiaty: w.powiaty, bledy: w.bledy.length } } });
  revalidatePath("/panel/regiony");
  const bl = w.bledy.length ? ` Pominięto ${w.bledy.length} wierszy, np. ${w.bledy.slice(0, 3).map((b) => `wiersz ${b.wiersz}: ${b.blad}`).join("; ")}.` : "";
  return { ok: `Zapisano ${w.zapisano} kodów (${w.gminy} gmin, ${w.powiaty} powiatów).${bl}` };
}
