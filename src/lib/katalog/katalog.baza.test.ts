/** Katalog strony publicznej z bazy: zmiana w panelu (baza) jest widoczna na stronie, demo ukryte poza DEMO_MODE. */
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("react", async (orig) => ({ ...(await orig<typeof import("react")>()), cache: <T,>(f: T) => f }));

const wlaczone = !!process.env.DATABASE_URL && process.env.POMIN_TESTY_BAZY !== "1";

describe.runIf(wlaczone)("katalog z bazy", async () => {
  const { db } = await import("@/lib/db");
  const { pobierzKatalog } = await import("./serwer");
  const id = randomUUID().slice(0, 8);
  const kat = await db().kategoria.findFirstOrThrow({ where: { slug: "kociol-pellet" } });
  const prod = await db().producent.create({ data: { nazwa: `Test katalog ${id}` } });
  const p = await db().produkt.create({ data: { slug: `test-katalog-${id}`, model: `Model ${id}`, producentId: prod.id, kategoriaId: kat.id, mocNominalnaKw: 14 } });
  const pDemo = await db().produkt.create({ data: { slug: `test-katalog-demo-${id}`, model: `Demo ${id}`, producentId: prod.id, kategoriaId: kat.id, demo: true } });
  await db().cena.create({ data: { produktId: p.id, sprzedazBrutto: 11110, zrodlo: "reczna" } });
  await db().grafika.create({ data: { produktId: p.id, url: "https://example.com/z.jpg", licencja: "ZOLTY" } });
  const poprzedni = process.env.DEMO_MODE;

  afterAll(async () => {
    process.env.DEMO_MODE = poprzedni;
    await db().grafika.deleteMany({ where: { produktId: { in: [p.id, pDemo.id] } } });
    await db().cena.deleteMany({ where: { produktId: { in: [p.id, pDemo.id] } } });
    await db().produkt.deleteMany({ where: { id: { in: [p.id, pDemo.id] } } });
    await db().producent.delete({ where: { id: prod.id } });
  });

  it("produkt z bazy z ceną z panelu; żółta grafika niewidoczna; demo ukryte bez DEMO_MODE", async () => {
    process.env.DEMO_MODE = "false";
    const k = await pobierzKatalog();
    const x = k.produkt(p.slug)!;
    expect(x).toMatchObject({ mocKw: 14, cenaBrutto: 11110, zdjecie: null, kategoria: "kociol-pellet" });
    expect(k.produkt(pDemo.slug)).toBeUndefined();
    expect(k.kategoria("kociol-pellet")?.grupa).toBe("Kotły na biomasę");
  });

  it("po zatwierdzeniu grafiki (zielony) zdjęcie jest publiczne; w DEMO_MODE demo widoczne", async () => {
    await db().grafika.updateMany({ where: { produktId: p.id }, data: { licencja: "ZIELONY" } });
    process.env.DEMO_MODE = "true";
    const k = await pobierzKatalog();
    expect(k.produkt(p.slug)?.zdjecie?.url).toBe("https://example.com/z.jpg");
    expect(k.produkt(pDemo.slug)?.demo).toBe(true);
  });
});
