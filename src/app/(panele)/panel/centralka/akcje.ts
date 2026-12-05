"use server";

import { revalidatePath } from "next/cache";
import { wymagajRoli } from "@/lib/sesja";
import { bazaDostepna, db } from "@/lib/db";
import { losowySekret, zaszyfruj } from "@/lib/sekrety";
import type { StanAkcji } from "@/components/panel/portfel/FormularzAkcji";
import { wczytajCentralke } from "@/lib/centralka/baza";
import { KLUCZ_CENTRALKI, sprawdzCentralke, type UstawieniaCentralki } from "@/lib/centralka/ustawienia";
import { zapiszUstawieniaModulu } from "@/lib/moduly/zapis";

async function nadzor() {
  const s = await wymagajRoli("nadzor", "admin");
  if (!bazaDostepna()) throw new Error("Brak bazy danych.");
  return s;
}

const bezSekretu = (u: UstawieniaCentralki) => ({ ...u, sekretWebhooka: u.sekretWebhooka ? "[ustawiony]" : null });

export async function zapiszCentralke(_: StanAkcji, f: FormData): Promise<StanAkcji> {
  const s = await nadzor();
  const obecne = await wczytajCentralke(db());
  const u: UstawieniaCentralki = {
    ...obecne,
    wlaczony: f.get("wlaczony") === "on",
    nagrywanie: f.get("nagrywanie") === "on",
    komunikatNagrywania: String(f.get("komunikat") ?? "").trim(),
  };
  const b = sprawdzCentralke(u);
  if (b) return { blad: b };
  await zapiszUstawieniaModulu(KLUCZ_CENTRALKI, u, s.email, bezSekretu(u));
  revalidatePath("/panel/centralka");
  revalidatePath("/panel/moduly");
  revalidatePath("/polityka-prywatnosci");
  return { ok: u.nagrywanie ? "Zapisano. Nagrywanie włączone – polityka prywatności pokazuje zasady nagrywania." : "Zapisano." };
}

/** Nowy sekret podpisu webhooka operatora: pokazywany raz, w bazie zaszyfrowany. */
export async function nowySekretWebhooka(_: StanAkcji): Promise<StanAkcji> {
  const s = await nadzor();
  const obecne = await wczytajCentralke(db());
  const jawny = losowySekret();
  const u = { ...obecne, sekretWebhooka: zaszyfruj(jawny) };
  await zapiszUstawieniaModulu(KLUCZ_CENTRALKI, u, s.email, { ...bezSekretu(u), zdarzenie: "nowy sekret webhooka" });
  revalidatePath("/panel/centralka");
  return { ok: `Nowy sekret (pokazujemy tylko raz – przekaż go operatorowi): ${jawny}` };
}
