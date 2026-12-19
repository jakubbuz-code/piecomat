"use server";

import { revalidatePath } from "next/cache";
import { wymagajRoli } from "@/lib/sesja";
import { bazaDostepna, db } from "@/lib/db";
import { zakonczMontaz, zmienSerwis } from "@/lib/przeglady/serwer";
import { dodajDokument, odhaczPozycje, rozpocznijWniosek, ustawWniosek } from "@/lib/wnioski/serwer";
import { odpowiedzNaOpinie } from "@/lib/opinie/serwer";
import type { Wynik } from "@/lib/zapytania/przejscia";

/** Akcje instalatora po przyjęciu zapytania (faza D): montaż, wniosek o dotację, opinia, serwis. Tylko własne zapytania. */
export type Stan = { ok?: string; blad?: string } | undefined;

async function instalator() {
  const s = await wymagajRoli("instalator");
  if (!s.instalatorId || !bazaDostepna()) throw new Error("Brak powiązanej firmy albo bazy danych.");
  return s as typeof s & { instalatorId: string };
}
const tekst = (f: FormData, k: string) => { const v = f.get(k); return typeof v === "string" ? v : ""; };
const wynik = (w: Wynik, ok: string, numer?: string): Stan => {
  if (!w.ok) return { blad: w.blad };
  if (numer) revalidatePath(`/instalator/zapytania/${numer}`);
  return { ok };
};

async function zWnioskiem(numer: string, f: (zapytanieId: string, aktor: { rodzaj: "instalator"; instalatorId: string; email: string }) => Promise<Wynik>, ok: string): Promise<Stan> {
  const s = await instalator();
  const z = await db().zapytanie.findUnique({ where: { numer }, select: { id: true, instalatorId: true } });
  if (!z || z.instalatorId !== s.instalatorId) return { blad: "Nie znaleziono zapytania." };
  return wynik(await f(z.id, { rodzaj: "instalator", instalatorId: s.instalatorId, email: s.email }), ok, numer);
}

export async function akcjaMontaz(numer: string, _: Stan, f: FormData): Promise<Stan> {
  const s = await instalator();
  const w = await zakonczMontaz(s.instalatorId, numer, { dataMontazu: tekst(f, "dataMontazu"), urzadzenie: tekst(f, "urzadzenie"), numerSeryjny: tekst(f, "numerSeryjny") }, s.email);
  revalidatePath("/instalator");
  return wynik(w, "Zapisano montaż. Klient dostał informację i (jeśli włączone) prośbę o opinię.", numer);
}

export async function akcjaRozpocznijWniosek(numer: string, _: Stan): Promise<Stan> {
  return zWnioskiem(numer, (id, a) => rozpocznijWniosek(id, a), "Utworzono wniosek.");
}

export async function akcjaWniosek(numer: string, _: Stan, f: FormData): Promise<Stan> {
  return zWnioskiem(numer, (id, a) => ustawWniosek(id, { scenariusz: tekst(f, "scenariusz"), etap: tekst(f, "etap"), terminUzupelnienia: tekst(f, "terminUzupelnienia"), uwagi: tekst(f, "uwagi") }, a), "Zapisano wniosek.");
}

export async function akcjaDokument(numer: string, _: Stan, f: FormData): Promise<Stan> {
  const plik = f.get("plik");
  if (!(plik instanceof File) || plik.size === 0) return { blad: "Wybierz plik." };
  return zWnioskiem(numer, (id, a) => dodajDokument(id, tekst(f, "klucz"), plik, a), "Dodano dokument.");
}

export async function akcjaOdhacz(numer: string, _: Stan, f: FormData): Promise<Stan> {
  return zWnioskiem(numer, (id, a) => odhaczPozycje(id, tekst(f, "klucz"), tekst(f, "gotowe") === "tak", a), "Zapisano.");
}

export async function akcjaOdpowiedz(numer: string, opiniaId: string, _: Stan, f: FormData): Promise<Stan> {
  const s = await instalator();
  return wynik(await odpowiedzNaOpinie(s.instalatorId, opiniaId, tekst(f, "odpowiedz"), s.email), "Zapisano odpowiedź.", numer);
}

export async function akcjaSerwis(id: string, _: Stan, f: FormData): Promise<Stan> {
  const s = await instalator();
  const w = await zmienSerwis(s.instalatorId, id, { status: tekst(f, "status") as "NOWE", umowiono: tekst(f, "umowiono"), notatka: tekst(f, "notatka") }, s.email);
  revalidatePath("/instalator/serwis");
  return wynik(w, "Zapisano.");
}
