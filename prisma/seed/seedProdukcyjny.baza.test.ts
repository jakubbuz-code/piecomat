/**
 * Seed produkcyjny na czystej, tymczasowej bazie: po `npm run db:seed:produkcja` (uruchomionym dwukrotnie – idempotencja)
 * nie ma żadnego rekordu demo = true, żadnych stawek, cen, instalatorów ani kont; słowniki są wgrane.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { Client } from "pg";

const wlaczone = !!process.env.DATABASE_URL && process.env.POMIN_TESTY_BAZY !== "1";
const KATALOG = path.resolve(import.meta.dirname, "../..");

describe.runIf(wlaczone)("seed produkcyjny – bez danych pokazowych", () => {
  const nazwa = `piecomat_seed_test_${randomUUID().slice(0, 8)}`;
  const glowny = new URL(process.env.DATABASE_URL!);
  const adresTestowy = new URL(glowny);
  adresTestowy.pathname = `/${nazwa}`;
  const serwis = new URL(glowny);
  serwis.pathname = "/postgres";
  const env = { ...process.env, DATABASE_URL: adresTestowy.toString() };
  const uruchom = (bin: string, args: string[]) =>
    execFileSync(path.join(KATALOG, "node_modules/.bin", bin), args, { cwd: KATALOG, env, stdio: "pipe" }).toString();
  let baza: Client;

  beforeAll(async () => {
    const s = new Client({ connectionString: serwis.toString() });
    await s.connect();
    await s.query(`CREATE DATABASE "${nazwa}"`);
    await s.end();
    uruchom("prisma", ["migrate", "deploy"]);
    uruchom("tsx", ["prisma/seed-produkcja.ts"]);
    uruchom("tsx", ["prisma/seed-produkcja.ts"]);
    baza = new Client({ connectionString: adresTestowy.toString() });
    await baza.connect();
  }, 240_000);

  afterAll(async () => {
    await baza?.end();
    const s = new Client({ connectionString: serwis.toString() });
    await s.connect();
    await s.query(`DROP DATABASE IF EXISTS "${nazwa}" WITH (FORCE)`);
    await s.end();
  });

  const liczba = async (sql: string) => Number((await baza.query<{ n: string }>(sql)).rows[0].n);

  it("żadna tabela z polem demo nie ma rekordu demo = true", async () => {
    const tabele = await baza.query<{ table_name: string }>(
      "SELECT table_name FROM information_schema.columns WHERE table_schema = 'public' AND column_name = 'demo'",
    );
    expect(tabele.rows.length).toBeGreaterThan(10);
    for (const { table_name } of tabele.rows) {
      expect({ tabela: table_name, demo: await liczba(`SELECT count(*) AS n FROM "${table_name}" WHERE demo = true`) }).toEqual({ tabela: table_name, demo: 0 });
    }
  });

  it("brak stawek, cen, instalatorów, kont, schematów i współczynników pokazowych", async () => {
    for (const t of ["StawkaPrac", "Cena", "Instalator", "Przydzial", "ObszarDzialania", "Uzytkownik", "SchematProducenta", "Konfiguracja"]) {
      expect({ t, n: await liczba(`SELECT count(*) AS n FROM "${t}"`) }).toEqual({ t, n: 0 });
    }
    expect(await liczba(`SELECT count(*) AS n FROM "Producent" WHERE nazwa = 'DemoTherm'`)).toBe(0);
  });

  it("słowniki są wgrane jednokrotnie (idempotencja)", async () => {
    expect(await liczba(`SELECT count(*) AS n FROM "Wojewodztwo"`)).toBe(16);
    expect(await liczba(`SELECT count(*) AS n FROM "Kategoria"`)).toBeGreaterThan(0);
    expect(await liczba(`SELECT count(*) AS n FROM "DefinicjaAtrybutu"`)).toBeGreaterThan(0);
    expect(await liczba(`SELECT count(*) AS n FROM "PozycjaPrac"`)).toBeGreaterThan(0);
    expect(await liczba(`SELECT count(*) AS n FROM "RegulaDotacji"`)).toBe(1);
    expect(await liczba(`SELECT count(*) AS n FROM "KategoriaOferty" WHERE aktywna = false`)).toBe(await liczba(`SELECT count(*) AS n FROM "KategoriaOferty"`));
  });
});
