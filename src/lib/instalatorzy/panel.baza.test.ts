/** Panel instalatora z bazy: obszar, kategorie, wstrzymanie, kontakt i certyfikaty – z logiem audytu. */
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const wlaczone = !!process.env.DATABASE_URL && process.env.POMIN_TESTY_BAZY !== "1";

describe.runIf(wlaczone)("panel instalatora – baza", async () => {
  const { db } = await import("@/lib/db");
  const { zapiszObszar, ustawWstrzymanie, zapiszKontakt, dodajCertyfikat, firmaInstalatora, certyfikatyDoOdnowienia } = await import("./panel");
  const poprzedniKatalog = process.env.KATALOG_PLIKOW;
  process.env.KATALOG_PLIKOW = mkdtempSync(path.join(tmpdir(), "inst-"));
  const id = randomUUID().slice(0, 8);
  const inst = await db().instalator.create({ data: { nazwa: `Test panelu ${id}`, nip: `PI${id}`, aktywny: true, statusKonta: "AKTYWNY", kategorie: ["kociol-pellet"] } });
  const woj = await db().wojewodztwo.findFirstOrThrow({ where: { nazwa: "małopolskie" } });

  afterAll(async () => {
    process.env.KATALOG_PLIKOW = poprzedniKatalog;
    const pliki = await db().certyfikat.findMany({ where: { instalatorId: inst.id }, select: { plikId: true } });
    await db().certyfikat.deleteMany({ where: { instalatorId: inst.id } });
    await db().plik.deleteMany({ where: { id: { in: pliki.map((p) => p.plikId!).filter(Boolean) } } });
    await db().obszarDzialania.deleteMany({ where: { instalatorId: inst.id } });
    await db().logAudytu.deleteMany({ where: { obiektId: inst.id } });
    await db().instalator.delete({ where: { id: inst.id } });
  });

  it("obszar i kategorie: zastępuje poprzednie, powiaty jako osobne wiersze, log audytu", async () => {
    await zapiszObszar(inst.id, { obszary: [{ wojewodztwoId: woj.id, powiaty: ["wielicki", "krakowski"] }], kategorie: ["kociol-pellet", "pompa-ciepla-powietrze-woda"] }, "jan@test.invalid");
    await zapiszObszar(inst.id, { obszary: [{ wojewodztwoId: woj.id, powiaty: ["wielicki"] }], kategorie: ["pompa-ciepla-powietrze-woda"] }, "jan@test.invalid");
    const f = await firmaInstalatora(inst.id);
    expect(f?.obszary.map((o) => o.powiatId)).toEqual(["wielicki"]);
    expect(f?.kategorie).toEqual(["pompa-ciepla-powietrze-woda"]);
    expect(await db().logAudytu.count({ where: { obiektId: inst.id, akcja: "instalator.obszar" } })).toBe(2);
  });

  it("wstrzymanie i wznowienie", async () => {
    await ustawWstrzymanie(inst.id, true, "jan@test.invalid");
    expect((await firmaInstalatora(inst.id))?.wstrzymany).toBe(true);
    await ustawWstrzymanie(inst.id, false, "jan@test.invalid");
    expect((await firmaInstalatora(inst.id))?.wstrzymany).toBe(false);
  });

  it("kontakt zapisany z historią", async () => {
    await zapiszKontakt(inst.id, { osobaKontaktowa: "Jan Test", telefon: "+48 600 000 000", email: `t-${id}@test.invalid`, adres: null }, "jan@test.invalid");
    expect((await firmaInstalatora(inst.id))?.osobaKontaktowa).toBe("Jan Test");
  });

  it("certyfikat: plik żółty, przypomnienie przed wygaśnięciem", async () => {
    const teraz = new Date("2026-12-05T12:00:00Z");
    await dodajCertyfikat(inst.id, { rodzaj: "uprawnienie", nazwa: "F-gaz", wazneDo: new Date("2026-12-20T22:59:59Z") }, { nazwa: "c.pdf", typ: "application/pdf", bajty: new TextEncoder().encode("%PDF-1.4 test") }, "jan@test.invalid");
    const f = await firmaInstalatora(inst.id, teraz);
    expect(f?.certyfikaty[0]).toMatchObject({ nazwa: "F-gaz", stan: "wygasa", plik: { status: "ZOLTY" } });
    expect(await certyfikatyDoOdnowienia(inst.id, teraz)).toBe(1);
    expect(await certyfikatyDoOdnowienia(inst.id, new Date("2026-01-01T00:00:00Z"))).toBe(0);
  });
});
