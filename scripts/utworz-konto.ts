/**
 * Tworzenie konta panelu (pierwszy admin, nadzór, instalator):
 *   KONTO_HASLO='…' npm run konto:utworz -- --email jan@firma.pl --rola admin [--imie "Jan"] [--instalator <id>]
 * Hasło tylko ze zmiennej środowiskowej (nie trafia do historii poleceń jako argument).
 * Nadzór i admin przy pierwszym logowaniu konfigurują 2FA.
 */
import "dotenv/config";
import { parseArgs } from "node:util";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { bladHasla, zahashujHaslo } from "../src/lib/auth/haslo";

const { values: a } = parseArgs({ options: { email: { type: "string" }, rola: { type: "string" }, imie: { type: "string" }, instalator: { type: "string" }, "zmien-haslo": { type: "boolean" } } });
const email = (a.email ?? "").trim().toLowerCase();
const rola = ({ admin: "ADMIN", nadzor: "NADZOR", instalator: "INSTALATOR" } as const)[(a.rola ?? "") as "admin" | "nadzor" | "instalator"];
const haslo = process.env.KONTO_HASLO ?? "";

async function main() {
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error("Podaj --email");
  if (!a["zmien-haslo"] && !rola) throw new Error("Podaj --rola admin|nadzor|instalator");
  const b = bladHasla(haslo, email);
  if (b) throw new Error(`KONTO_HASLO: ${b}`);
  const p = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
  try {
    const hasloHash = await zahashujHaslo(haslo);
    if (a["zmien-haslo"]) {
      await p.uzytkownik.update({ where: { email }, data: { hasloHash } });
      console.log(`Zmieniono hasło: ${email}`);
      return;
    }
    if (rola === "INSTALATOR" && !a.instalator) throw new Error("Konto instalatora wymaga --instalator <id firmy>");
    const u = await p.uzytkownik.create({ data: { email, rola: rola!, imie: a.imie ?? null, hasloHash, instalatorId: a.instalator ?? null } });
    await p.logAudytu.create({ data: { akcja: "konto.utworzone.cli", obiekt: "Uzytkownik", obiektId: email, uzytkownikId: u.id, zmiany: { rola } } });
    console.log(`Utworzono konto ${email} (${rola}).${rola !== "INSTALATOR" ? " Przy pierwszym logowaniu ustaw 2FA." : ""}`);
  } finally {
    await p.$disconnect();
  }
}
main().catch((e) => { console.error(e.message); process.exit(1); });
