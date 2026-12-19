"use server";

import { revalidatePath } from "next/cache";
import { wymagajRoli } from "@/lib/sesja";
import { db } from "@/lib/db";
import { parsujPlikKodow } from "@/lib/regiony/kody";
import { importujKody, podgladImportuKodow } from "@/lib/regiony/serwer";

export type Stan = { ok?: string; blad?: string } | undefined;

const MAKS_BAJTOW = 20 * 1024 * 1024;

const opisBledow = (b: { wiersz: number; blad: string }[]) => b.slice(0, 5).map((x) => `linia ${x.wiersz}: ${x.blad}`).join("; ");
const opisKonfliktow = (k: { kod: string; teryty: string[]; linie: number[] }[]) =>
  k.slice(0, 5).map((x) => `${x.kod} → TERYT ${x.teryty.join(" / ")} (linie ${x.linie.join(", ")})`).join("; ");

export async function importujPlikKodow(_: Stan, f: FormData): Promise<Stan> {
  const s = await wymagajRoli("admin", "nadzor");
  const plik = f.get("plik");
  if (!(plik instanceof File) || plik.size === 0) return { blad: "Wybierz plik CSV." };
  if (plik.size > MAKS_BAJTOW) return { blad: "Plik większy niż 20 MB – podziel go na części." };
  const { wiersze, bledy } = parsujPlikKodow(await plik.text());
  if (wiersze.length === 0) return { blad: `Brak poprawnych wierszy. ${opisBledow(bledy)}` };
  if (f.get("tryb") === "podglad") {
    const p = await podgladImportuKodow(wiersze, bledy);
    const konfl = p.konflikty.length
      ? ` Konflikty (${p.konflikty.length}): ten sam kod z różnymi gminami – nie zostaną zmapowane (kolejka ręczna)${p.istniejaceKonfliktowe ? `, ${p.istniejaceKonfliktowe} z nich zostanie usuniętych ze słownika` : ""}: ${opisKonfliktow(p.konflikty)}${p.konflikty.length > 5 ? " …" : ""}.`
      : " Brak konfliktów kodów.";
    const bl = p.bledy.length ? ` Błędne wiersze (${p.bledy.length}): ${opisBledow(p.bledy)}${p.bledy.length > 5 ? " …" : ""}.` : "";
    return { ok: `Podgląd (nic nie zapisano): do zapisu ${p.doZapisu} kodów (${p.gminy} gmin, ${p.powiaty} powiatów).${konfl}${bl}` };
  }
  const w = await importujKody(wiersze, bledy);
  await db().logAudytu.create({ data: { akcja: "regiony.import_kodow", obiekt: "KodPocztowy", obiektId: plik.name.slice(0, 100), zmiany: { kto: s.email, zapisano: w.zapisano, gminy: w.gminy, powiaty: w.powiaty, bledy: w.bledy.length, konflikty: w.konflikty.length, usunietoKonfliktowych: w.usunietoKonfliktowych } } });
  revalidatePath("/panel/regiony");
  const bl = w.bledy.length ? ` Pominięto ${w.bledy.length} wierszy, np. ${opisBledow(w.bledy.slice(0, 3))}.` : "";
  const konfl = w.konflikty.length ? ` Niezmapowane (konflikt – różne gminy dla jednego kodu, kolejka ręczna): ${w.konflikty.length}, np. ${opisKonfliktow(w.konflikty.slice(0, 3))}${w.usunietoKonfliktowych ? `; usunięto ze słownika: ${w.usunietoKonfliktowych}` : ""}.` : "";
  return { ok: `Zapisano ${w.zapisano} kodów (${w.gminy} gmin, ${w.powiaty} powiatów).${konfl}${bl}` };
}
