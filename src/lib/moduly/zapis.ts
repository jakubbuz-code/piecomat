import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";

/**
 * Zapis ustawień modułu w tabeli Konfiguracja z wpisem w LogAudytu.
 * `doLogu` – wersja bez sekretów (sekrety nigdy nie trafiają do logów).
 */
export async function zapiszUstawieniaModulu(klucz: string, wartosc: object, kto: string, doLogu: object = wartosc) {
  const w = wartosc as Prisma.InputJsonValue;
  await db().$transaction([
    db().konfiguracja.upsert({ where: { klucz }, update: { wartosc: w, zatwierdzil: kto }, create: { klucz, wartosc: w, zatwierdzil: kto } }),
    db().logAudytu.create({ data: { akcja: `konfiguracja.${klucz}`, obiekt: "Konfiguracja", obiektId: klucz, zmiany: { kto, ...doLogu } as Prisma.InputJsonValue } }),
  ]);
}
