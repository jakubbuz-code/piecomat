import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { KLUCZE_MODULOW, scalUstawienia, sprawdzUstawienia, type Modul, type Ustawienia } from "./ustawienia";

export async function wczytajModul<M extends Modul>(modul: M, tx?: Prisma.TransactionClient): Promise<Ustawienia[M]> {
  const k = await (tx ?? db()).konfiguracja.findUnique({ where: { klucz: KLUCZE_MODULOW[modul] } });
  return scalUstawienia(modul, k?.wartosc);
}

export async function wczytajModuly(): Promise<Ustawienia> {
  const wpisy = await db().konfiguracja.findMany({ where: { klucz: { in: Object.values(KLUCZE_MODULOW) } } });
  const z = (m: Modul) => wpisy.find((w) => w.klucz === KLUCZE_MODULOW[m])?.wartosc;
  return { przeglady: scalUstawienia("przeglady", z("przeglady")), wnioski: scalUstawienia("wnioski", z("wnioski")), opinie: scalUstawienia("opinie", z("opinie")), finansowanie: scalUstawienia("finansowanie", z("finansowanie")) };
}

/** Zapis ustawień modułu (walidacja zod) z wpisem do LogAudytu: kto, przed, po. */
export async function zapiszModul<M extends Modul>(modul: M, wartosc: unknown, kto: string): Promise<{ ok: true; wartosc: Ustawienia[M] } | { ok: false; blad: string }> {
  const w = sprawdzUstawienia(modul, wartosc);
  if (!w.ok) return w;
  const klucz = KLUCZE_MODULOW[modul];
  await db().$transaction(async (tx) => {
    const przed = await tx.konfiguracja.findUnique({ where: { klucz } });
    const v = w.wartosc as unknown as Prisma.InputJsonValue;
    await tx.konfiguracja.upsert({ where: { klucz }, update: { wartosc: v, zatwierdzil: kto }, create: { klucz, wartosc: v, zatwierdzil: kto } });
    await tx.logAudytu.create({ data: { akcja: `konfiguracja.${modul}`, obiekt: "Konfiguracja", obiektId: klucz, zmiany: { kto, przed: (przed?.wartosc ?? null) as Prisma.InputJsonValue, po: v } as Prisma.InputJsonValue } });
  });
  return w;
}

/** Kto ostatnio zmienił ustawienia modułu (null = wartości domyślne). */
export async function ktoZmienil(modul: Modul) {
  const k = await db().konfiguracja.findUnique({ where: { klucz: KLUCZE_MODULOW[modul] }, select: { zatwierdzil: true, zmieniono: true } });
  return k;
}
