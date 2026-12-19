import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

/**
 * Połączenie do testów bazodanowych (jak w portfel/ksiega.test.ts): bez DATABASE_URL albo z POMIN_TESTY_BAZY=1 → null (testy pominięte);
 * DATABASE_URL ustawione, ale baza niedostępna → błąd.
 */
export async function polaczTestowo(): Promise<PrismaClient | null> {
  if (!process.env.DATABASE_URL || process.env.POMIN_TESTY_BAZY === "1") return null;
  const p = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL, max: 6 }) });
  try {
    await p.kampaniaReklamowa.count();
    return p;
  } catch (e) {
    await p.$disconnect().catch(() => {});
    throw new Error(`Testy bazodanowe: DATABASE_URL ustawione, ale baza niedostępna albo bez migracji (npx prisma migrate deploy). ${(e as Error).message}`);
  }
}

/** Zachowanie i przywrócenie wpisu Konfiguracja zmienianego przez test. */
export async function zachowajKonfiguracje(p: PrismaClient, klucz: string) {
  const przed = await p.konfiguracja.findUnique({ where: { klucz } });
  return async () => {
    if (przed) await p.konfiguracja.upsert({ where: { klucz }, update: { wartosc: przed.wartosc as object, zatwierdzil: przed.zatwierdzil }, create: { klucz, wartosc: przed.wartosc as object, zatwierdzil: przed.zatwierdzil } });
    else await p.konfiguracja.deleteMany({ where: { klucz } });
  };
}
