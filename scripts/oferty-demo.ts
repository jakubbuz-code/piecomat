/**
 * Oferty pokazowe „Gdzie kupić” na istniejącej bazie (staging): `npm run db:seed:oferty-demo`.
 * Działa tylko przy DEMO_MODE=true – na produkcji nie wgrywa niczego.
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { wgrajOfertyPokazowe } from "../src/lib/gdzieKupic/seedDemo";

async function main() {
  if (process.env.DEMO_MODE !== "true") {
    console.log("DEMO_MODE nie jest ustawione na true – oferty pokazowe nie zostały wgrane.");
    return;
  }
  const p = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
  try {
    console.log("Oferty pokazowe wgrane:", await wgrajOfertyPokazowe(p));
  } finally {
    await p.$disconnect();
  }
}

main();
