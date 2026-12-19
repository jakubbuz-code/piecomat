/** Zbiorcza lista „do weryfikacji” z bazy: braki produktów, wymagań kominowych, licencji i treści. */
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const wlaczone = !!process.env.DATABASE_URL && process.env.POMIN_TESTY_BAZY !== "1";

describe.runIf(wlaczone)("lista do weryfikacji", async () => {
  const { db } = await import("@/lib/db");
  const { listaDoWeryfikacji, sumaBrakow } = await import("./serwer");
  const id = randomUUID().slice(0, 8);
  const kat = await db().kategoria.findFirstOrThrow({ where: { slug: "kociol-pellet" } });
  const prod = await db().producent.create({ data: { nazwa: `000 Test listy ${id}` } });
  const p = await db().produkt.create({ data: { slug: `test-lista-${id}`, model: `000 Model ${id}`, producentId: prod.id, kategoriaId: kat.id } });
  await db().wymaganieKominowe.create({ data: { produktId: p.id, klucz: "wklad_kominowy" } });

  afterAll(async () => {
    await db().wymaganieKominowe.deleteMany({ where: { produktId: p.id } });
    await db().produkt.delete({ where: { id: p.id } });
    await db().producent.delete({ where: { id: prod.id } });
  });

  it("nowy produkt bez danych trafia na listę z linkiem do uzupełnienia", async () => {
    const g = await listaDoWeryfikacji();
    const produkty = g.find((x) => x.klucz === "produkty")!;
    expect(produkty.pozycje).toContainEqual(expect.objectContaining({ nazwa: `${prod.nazwa} ${p.model}`, href: `/panel/produkty/${p.slug}` }));
    expect(g.find((x) => x.klucz === "komin")!.liczba).toBeGreaterThan(0);
    expect(g.find((x) => x.klucz === "producenci")!.pozycje).toContainEqual(expect.objectContaining({ nazwa: prod.nazwa, szczegol: "zdjęcia: czerwony, schematy: czerwony" }));
    expect(sumaBrakow(g)).toBeGreaterThanOrEqual(3);
  });

  it("każda grupa ma opis, link i „czeka na”; liczba ≥ liczby pokazanych pozycji", async () => {
    for (const x of await listaDoWeryfikacji()) {
      expect(x.href.startsWith("/")).toBe(true);
      expect(x.czekaNa.length).toBeGreaterThan(0);
      expect(x.liczba).toBeGreaterThanOrEqual(x.klucz === "regiony" || x.klucz === "stawki" ? 0 : x.pozycje.length);
    }
  });
});
