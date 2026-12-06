/**
 * Seed produkcyjny: wyłącznie słowniki i struktury konieczne do działania (prisma/seed/slowniki.ts).
 * Bez danych pokazowych (demo = true), stawek, cen i kont. Idempotentny – można uruchamiać wielokrotnie.
 * Pierwsze konto administratora: `npm run konto:utworz`.
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { wgrajSlowniki } from "./seed/slowniki";

const p = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });

async function main() {
  await wgrajSlowniki(p, { ofertyDemo: false });
  console.log("Seed produkcyjny zakończony:", await p.kategoria.count(), "kategorii,", await p.produkt.count({ where: { demo: false } }), "produktów (do weryfikacji); bez danych demo");
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => p.$disconnect());
