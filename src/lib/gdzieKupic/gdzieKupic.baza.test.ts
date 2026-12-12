/** „Gdzie kupić” z bazą: import feedu (dopasowanie, kolejka, wyłączenie), przekierowanie z licznikiem, demo ukryte poza DEMO_MODE. */
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("react", async (orig) => ({ ...(await orig<typeof import("react")>()), cache: <T,>(f: T) => f }));

const wlaczone = !!process.env.DATABASE_URL && process.env.POMIN_TESTY_BAZY !== "1";

describe.runIf(wlaczone)("gdzie kupić – baza", async () => {
  const { db } = await import("@/lib/db");
  const { zapiszFeed, przejdzDoOferty, ofertyDoKarty, podsumowaniaOfert } = await import("./serwer");
  const { czytajFeed } = await import("./feed");
  const id = randomUUID().slice(0, 8);
  const ean = "5901234123457";
  const kat = await db().kategoria.findFirstOrThrow({ where: { slug: "kociol-pellet" } });
  const prod = await db().producent.create({ data: { nazwa: `Test oferty ${id}` } });
  const p = await db().produkt.create({ data: { slug: `test-oferty-${id}`, model: `Model ${id}`, producentId: prod.id, kategoriaId: kat.id, ean, kodProducenta: `KOD${id}`.toUpperCase() } });
  const z = await db().zrodloOfert.create({ data: { sklep: `Sklep testowy ${id}`, rodzaj: "FEED_CSV", szablonLinku: "https://siec.example/k?u={url}" } });
  const zDemo = await db().zrodloOfert.create({ data: { sklep: `Sklep demo ${id}`, rodzaj: "RECZNE", demo: true } });
  const poprzedni = process.env.DEMO_MODE;
  const enc = (s: string) => new TextEncoder().encode(s);

  afterAll(async () => {
    process.env.DEMO_MODE = poprzedni;
    const zr = [z.id, zDemo.id];
    await db().klikniecieOferty.deleteMany({ where: { zrodloId: { in: zr } } });
    await db().ofertaSklepu.deleteMany({ where: { zrodloId: { in: zr } } });
    await db().dopasowanieOferty.deleteMany({ where: { zrodloId: { in: zr } } });
    await db().importOfert.deleteMany({ where: { zrodloId: { in: zr } } });
    await db().logAudytu.deleteMany({ where: { obiektId: { in: zr } } });
    await db().zrodloOfert.deleteMany({ where: { id: { in: zr } } });
    await db().cenaOfertDzienna.deleteMany({ where: { produktId: p.id } });
    await db().produkt.delete({ where: { id: p.id } });
    await db().producent.delete({ where: { id: prod.id } });
  });

  it("import: EAN i kod dopasowane do jednej oferty, reszta do kolejki", async () => {
    const csv = `id;ean;kod_producenta;nazwa;cena_brutto;url;dostepnosc\nA;${ean};;Kocioł;9 999,00;https://s.example/a;1\nB;;KOD-${id};Kocioł 2;9 899,00;https://s.example/b;3\nC;;;Kran łazienkowy;199;https://s.example/c;1\n`;
    const w = await zapiszFeed(z.id, czytajFeed(enc(csv)), "test.csv", "test");
    expect(w).toMatchObject({ dopasowane: 2, doKolejki: 1, wylaczone: 0 });
    const oferty = await ofertyDoKarty(p.slug);
    expect(oferty.map((o) => o.cenaBrutto)).toEqual([9899, 9999]);
    expect((await podsumowaniaOfert([p.slug]))[p.slug]).toMatchObject({ od: 9899, liczba: 1, demo: false });
    // Historia ceny: zapis najniższej ceny dnia przy imporcie.
    const h = await db().cenaOfertDzienna.findMany({ where: { produktId: p.id } });
    expect(h.map((x) => x.najnizsza.toNumber())).toEqual([9899]);
  });

  it("przekierowanie: link partnerski z szablonu i zapis kliknięcia bez danych osobowych", async () => {
    const [o] = await ofertyDoKarty(p.slug);
    const cel = await przejdzDoOferty(o.id, "karta", true);
    expect(cel).toEqual({ rodzaj: "sklep", url: "https://siec.example/k?u=https%3A%2F%2Fs.example%2Fb" });
    const k = await db().klikniecieOferty.findMany({ where: { ofertaId: o.id } });
    expect(k).toHaveLength(1);
    expect(k[0]).toMatchObject({ miejsce: "karta", produktId: p.id });
    expect(await przejdzDoOferty("nieistnieje1234", null, true)).toEqual({ rodzaj: "brak", slug: null });
  });

  it("{klik}: identyfikator zapisanego kliknięcia trafia do linku partnerskiego (subID)", async () => {
    const przed = await db().zrodloOfert.findUniqueOrThrow({ where: { id: z.id } });
    await db().zrodloOfert.update({ where: { id: z.id }, data: { szablonLinku: "https://siec.example/k?u={url}&subid={klik}" } });
    try {
      const [o] = await ofertyDoKarty(p.slug);
      const cel = await przejdzDoOferty(o.id, "lista", true);
      const ostatnie = await db().klikniecieOferty.findFirstOrThrow({ where: { ofertaId: o.id, miejsce: "lista" } });
      expect(cel).toEqual({ rodzaj: "sklep", url: `https://siec.example/k?u=https%3A%2F%2Fs.example%2Fb&subid=${ostatnie.id}` });
      // Bez liczenia (robot / limit) – bez zapisu i pusty {klik}.
      expect(await przejdzDoOferty(o.id, "lista", false)).toEqual({ rodzaj: "sklep", url: "https://siec.example/k?u=https%3A%2F%2Fs.example%2Fb&subid=" });
    } finally {
      await db().zrodloOfert.update({ where: { id: z.id }, data: { szablonLinku: przed.szablonLinku } });
    }
  });

  it("kolejny import bez pozycji B wyłącza ją; decyzja „pomiń” jest pamiętana", async () => {
    await db().dopasowanieOferty.updateMany({ where: { zrodloId: z.id, klucz: "C" }, data: { status: "POMINIETE" } });
    const csv = `id;ean;nazwa;cena_brutto;url\nA;${ean};Kocioł;9 500;https://s.example/a\nC;;Kran;199;https://s.example/c\n`;
    const w = await zapiszFeed(z.id, czytajFeed(enc(csv)), "test2.csv", "test");
    expect(w).toMatchObject({ dopasowane: 1, doKolejki: 0, wylaczone: 1 });
    const oferty = await ofertyDoKarty(p.slug);
    expect(oferty.map((o) => o.cenaBrutto)).toEqual([9500]);
    const b = await db().ofertaSklepu.findFirstOrThrow({ where: { zrodloId: z.id, klucz: "B" } });
    expect((await przejdzDoOferty(b.id, null, false))).toEqual({ rodzaj: "brak", slug: p.slug });
  });

  it("oferta nieaktualna znika; demo widoczne tylko w DEMO_MODE i prowadzi na stronę pokazową", async () => {
    await db().zrodloOfert.update({ where: { id: z.id }, data: { waznoscGodzin: 1 } });
    await db().ofertaSklepu.updateMany({ where: { zrodloId: z.id }, data: { aktualizacja: new Date(Date.now() - 2 * 3600_000) } });
    expect(await ofertyDoKarty(p.slug)).toEqual([]);
    const d = await db().ofertaSklepu.create({ data: { zrodloId: zDemo.id, produktId: p.id, klucz: "d", url: "https://sklep-pokazowy.invalid/a/x", cenaBrutto: 1000, aktualizacja: new Date(), demo: true } });
    process.env.DEMO_MODE = "false";
    expect(await ofertyDoKarty(p.slug)).toEqual([]);
    expect((await przejdzDoOferty(d.id, null, false)).rodzaj).toBe("brak");
    process.env.DEMO_MODE = "true";
    expect((await ofertyDoKarty(p.slug)).map((o) => o.sklep)).toEqual([zDemo.sklep]);
    expect(await przejdzDoOferty(d.id, null, false)).toEqual({ rodzaj: "demo", sklep: zDemo.sklep, slug: p.slug });
  });
});
