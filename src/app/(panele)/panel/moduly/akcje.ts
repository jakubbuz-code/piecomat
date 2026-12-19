"use server";

import { revalidatePath } from "next/cache";
import { wymagajRoli } from "@/lib/sesja";
import { bazaDostepna, db } from "@/lib/db";
import { KLUCZ_USTAWIEN } from "@/lib/czasReakcji/serwer";
import { sprawdzUstawienia, type UstawieniaCzasuReakcji } from "@/lib/czasReakcji/termin";

export type Stan = { ok?: string; blad?: string; wartosci?: UstawieniaCzasuReakcji } | undefined;

const liczba = (v: FormDataEntryValue | null) => (v == null || String(v).trim() === "" ? null : Number(String(v).replace(",", ".")));

export async function zapiszCzasReakcji(_: Stan, f: FormData): Promise<Stan> {
  const s = await wymagajRoli("nadzor", "admin");
  if (!bazaDostepna()) return { blad: "Brak bazy danych." };
  const godz = (v: FormDataEntryValue | null) => Number(String(v ?? "").split(":")[0]);
  const u: UstawieniaCzasuReakcji = {
    wlaczony: f.get("wlaczony") === "on",
    limitRoboczyMin: Math.round((liczba(f.get("limitRoboczyH")) ?? NaN) * 60),
    limitWolnyMin: liczba(f.get("limitWolnyH")) == null ? null : Math.round(liczba(f.get("limitWolnyH"))! * 60),
    godzinaOd: godz(f.get("godzinaOd")),
    godzinaDo: godz(f.get("godzinaDo")),
    dniRobocze: f.getAll("dni").map(Number).filter((d) => d >= 1 && d <= 7),
    maksPrzekazan: Number(f.get("maksPrzekazan")),
  };
  const blad = sprawdzUstawienia(u);
  if (blad) return { blad, wartosci: u };
  await db().$transaction([
    db().konfiguracja.upsert({ where: { klucz: KLUCZ_USTAWIEN }, update: { wartosc: { ...u }, zatwierdzil: s.email }, create: { klucz: KLUCZ_USTAWIEN, wartosc: { ...u }, zatwierdzil: s.email } }),
    db().logAudytu.create({ data: { akcja: "konfiguracja.czasReakcji", obiekt: "Konfiguracja", obiektId: KLUCZ_USTAWIEN, zmiany: { kto: s.email, ...u } } }),
  ]);
  revalidatePath("/panel/moduly");
  return { ok: "Zapisano. Nowe ustawienia obowiązują dla kolejnych przydziałów.", wartosci: u };
}
