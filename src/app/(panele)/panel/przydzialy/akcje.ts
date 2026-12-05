"use server";

import { revalidatePath } from "next/cache";
import { wymagajRoli } from "@/lib/sesja";
import { db } from "@/lib/db";
import { przydzielRecznie } from "@/lib/czasReakcji/serwer";
import { zaleznosciProdukcyjne } from "@/lib/leady/serwer";

export type Stan = { ok?: string; blad?: string } | undefined;

const audyt = (kto: string, akcja: string, obiektId: string, zmiany: Record<string, unknown>) =>
  db().logAudytu.create({ data: { akcja, obiekt: "Przydzial", obiektId, zmiany: { kto, ...zmiany } } });

export async function dodajPrzydzial(_: Stan, f: FormData): Promise<Stan> {
  const s = await wymagajRoli("nadzor", "admin");
  const instalatorId = String(f.get("instalatorId") ?? "");
  const wojewodztwoId = String(f.get("wojewodztwoId") ?? "");
  const powiat = String(f.get("powiat") ?? "").trim().toLocaleLowerCase("pl") || null;
  const kolejnosc = Number(f.get("kolejnosc"));
  if (!instalatorId || !wojewodztwoId) return { blad: "Wybierz firmę i województwo." };
  if (!Number.isInteger(kolejnosc) || kolejnosc < 1 || kolejnosc > 99) return { blad: "Kolejność: liczba 1–99." };
  if (powiat && (powiat.length > 60 || !/^[\p{L} .-]+$/u.test(powiat))) return { blad: "Nazwa powiatu: same litery, spacje i myślniki." };
  const jest = await db().przydzial.findFirst({ where: { instalatorId, wojewodztwoId, powiatId: powiat } });
  if (jest) return { blad: "Taki przydział już istnieje. Zmień jego kolejność w tabeli." };
  const p = await db().przydzial.create({ data: { instalatorId, wojewodztwoId, powiatId: powiat, kolejnosc } });
  await audyt(s.email, "przydzial.dodanie", p.id, { instalatorId, wojewodztwoId, powiat, kolejnosc });
  revalidatePath("/panel/przydzialy");
  return { ok: "Dodano przydział." };
}

export async function zmienKolejnosc(id: string, _: Stan, f: FormData): Promise<Stan> {
  const s = await wymagajRoli("nadzor", "admin");
  const kolejnosc = Number(f.get("kolejnosc"));
  if (!Number.isInteger(kolejnosc) || kolejnosc < 1 || kolejnosc > 99) return { blad: "1–99" };
  await db().przydzial.update({ where: { id }, data: { kolejnosc } });
  await audyt(s.email, "przydzial.kolejnosc", id, { kolejnosc });
  revalidatePath("/panel/przydzialy");
  return { ok: "Zapisano" };
}

export async function usunPrzydzial(id: string, _: Stan): Promise<Stan> {
  const s = await wymagajRoli("nadzor", "admin");
  const p = await db().przydzial.delete({ where: { id } }).catch(() => null);
  if (!p) return { blad: "Nie znaleziono" };
  await audyt(s.email, "przydzial.usuniecie", id, { instalatorId: p.instalatorId, wojewodztwoId: p.wojewodztwoId, powiat: p.powiatId });
  revalidatePath("/panel/przydzialy");
  return { ok: "Usunięto" };
}

export async function przydzielZapytanie(numer: string, _: Stan, f: FormData): Promise<Stan> {
  const s = await wymagajRoli("nadzor", "admin");
  const instalatorId = String(f.get("instalatorId") ?? "");
  if (!instalatorId) return { blad: "Wybierz firmę." };
  const w = await przydzielRecznie(numer, instalatorId, s.email, zaleznosciProdukcyjne());
  if (!w.ok) return { blad: w.blad };
  revalidatePath("/panel/przydzialy");
  revalidatePath("/panel/zapytania");
  return { ok: "Przydzielono i wysłano do firmy." };
}
