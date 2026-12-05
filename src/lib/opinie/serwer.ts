import "server-only";
import { z } from "zod";
import { db } from "@/lib/db";
import { wczytajModul } from "@/lib/moduly/serwer";
import type { Wynik } from "@/lib/zapytania/przejscia";
import { mozeWystawic, schematOpiniiKlienta, sredniaPubliczna } from "./reguly";

/** Klient wystawia opinię przez strefę klienta (token). Opinia czeka na moderację nadzoru. */
export async function wystawOpinie(zapytanieId: string, dane: { ocena: unknown; komentarz: unknown }): Promise<Wynik> {
  const w = schematOpiniiKlienta.safeParse({ ocena: dane.ocena, komentarz: typeof dane.komentarz === "string" ? dane.komentarz : "" });
  if (!w.success) return { ok: false, blad: w.error.issues[0].message };
  const u = await wczytajModul("opinie");
  const z0 = await db().zapytanie.findUnique({ where: { id: zapytanieId }, include: { instalacja: true, opinia: true } });
  if (!z0) return { ok: false, blad: "Nie znaleziono zapytania." };
  const m = mozeWystawic({ status: z0.status, maInstalacje: !!z0.instalacja, maOpinie: !!z0.opinia, zanonimizowano: !!z0.zanonimizowano }, u);
  if (!m.ok) return m;
  try {
    await db().$transaction([
      db().opinia.create({ data: { zapytanieId, instalatorId: z0.instalacja!.instalatorId, ocena: w.data.ocena, komentarz: w.data.komentarz || null, demo: z0.demo } }),
      db().logAudytu.create({ data: { akcja: "opinia.wystawienie", obiekt: "Zapytanie", obiektId: zapytanieId, zmiany: { kto: "klient", ocena: w.data.ocena } } }),
    ]);
  } catch {
    return { ok: false, blad: "Opinia do tego zlecenia została już wystawiona." };
  }
  return { ok: true };
}

export const schematModeracji = z.object({ decyzja: z.enum(["ZATWIERDZONA", "ODRZUCONA"]), powod: z.string().trim().max(500) });

export async function moderujOpinie(id: string, dane: z.input<typeof schematModeracji>, kto: string): Promise<Wynik> {
  const w = schematModeracji.safeParse(dane);
  if (!w.success) return { ok: false, blad: "Wybierz decyzję." };
  if (w.data.decyzja === "ODRZUCONA" && w.data.powod.length < 5) return { ok: false, blad: "Podaj powód odrzucenia (zgodny z zasadami publikacji)." };
  const o = await db().opinia.findUnique({ where: { id } });
  if (!o) return { ok: false, blad: "Nie znaleziono opinii." };
  await db().$transaction([
    db().opinia.update({ where: { id }, data: { status: w.data.decyzja, moderowal: kto, moderowano: new Date(), powodOdrzucenia: w.data.decyzja === "ODRZUCONA" ? w.data.powod : null } }),
    db().logAudytu.create({ data: { akcja: "opinia.moderacja", obiekt: "Opinia", obiektId: id, zmiany: { kto, przed: o.status, po: w.data.decyzja, powod: w.data.powod || null } } }),
  ]);
  return { ok: true };
}

/** Odpowiedź instalatora na opinię o własnej firmie. */
export async function odpowiedzNaOpinie(instalatorId: string, id: string, tresc: string, kto: string): Promise<Wynik> {
  const t = tresc.trim();
  if (t.length < 2 || t.length > 2000) return { ok: false, blad: "Odpowiedź: od 2 do 2000 znaków." };
  const o = await db().opinia.findUnique({ where: { id } });
  if (!o || o.instalatorId !== instalatorId) return { ok: false, blad: "Nie znaleziono opinii." };
  await db().$transaction([
    db().opinia.update({ where: { id }, data: { odpowiedz: t, odpowiedziano: new Date() } }),
    db().logAudytu.create({ data: { akcja: "opinia.odpowiedz", obiekt: "Opinia", obiektId: id, zmiany: { kto } } }),
  ]);
  return { ok: true };
}

/** Ocena firmy do pokazania publicznie – null, dopóki moduł jest wyłączony. */
export async function ocenaInstalatora(instalatorId: string) {
  const u = await wczytajModul("opinie");
  if (!u.wlaczony) return null;
  const opinie = await db().opinia.findMany({ where: { instalatorId, status: "ZATWIERDZONA", demo: false }, select: { ocena: true, status: true, demo: true } });
  return sredniaPubliczna(opinie, u);
}
