/** Treści zgód z wersjami i umowa instalatora na prawdziwej bazie (sekcja 17). */
import { afterAll, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";

vi.mock("server-only", () => ({}));

const wlaczone = !!process.env.DATABASE_URL && process.env.POMIN_TESTY_BAZY !== "1";

describe.runIf(wlaczone)("zgody i umowa – wersje w bazie", async () => {
  const { db } = await import("@/lib/db");
  const { aktualneTresci, wersjeDoLogu, opublikujWersje } = await import("./serwer");
  const { akceptujUmowe, stanUmowy } = await import("./umowa");
  const { UMOWA_INSTALATORA } = await import("./rodzaje");
  // Daleka przyszłość: publikacje testowe nie zmieniają treści widocznych dziś w aplikacji.
  const OD = new Date("2099-01-01T00:00:00+01:00");
  const TERAZ = new Date("2099-06-01T00:00:00+01:00");
  const utworzone: string[] = [];
  const id = randomUUID().slice(0, 8);
  let instalatorId = "";

  afterAll(async () => {
    if (instalatorId) {
      await db().akceptacjaUmowy.deleteMany({ where: { instalatorId } });
      await db().logAudytu.deleteMany({ where: { obiektId: instalatorId } });
      await db().instalator.delete({ where: { id: instalatorId } });
    }
    await db().trescPrawna.deleteMany({ where: { id: { in: utworzone } } });
  });

  it("nowa wersja zgody z kodu dostaje kolejny numer i staje się obowiązująca", async () => {
    const przed = await db().trescPrawna.findFirst({ where: { rodzaj: "marketing_email" }, orderBy: { wersja: "desc" } });
    const t = await opublikujWersje("marketing_email", { tytul: "Zgoda testowa", tresc: "Treść testowa zgody.", obowiazujeOd: OD, autor: "test" });
    utworzone.push(t.id);
    expect(t.wersja).toBe(przed ? przed.wersja + 1 : 2);
    const akt = await aktualneTresci(["marketing_email"], TERAZ);
    expect(akt.marketing_email).toMatchObject({ wersja: t.wersja, tresc: "Treść testowa zgody." });
    // Przed datą obowiązywania nadal obowiązuje poprzednia treść.
    expect((await aktualneTresci(["marketing_email"], new Date("2098-12-31T12:00:00Z"))).marketing_email?.wersja).not.toBe(t.wersja);
  });

  it("log zgód przyjmuje tylko istniejące wersje (inna = obowiązująca)", async () => {
    const t = await db().trescPrawna.findFirstOrThrow({ where: { id: utworzone[0] } });
    expect((await wersjeDoLogu(["marketing_email"], { wersja_marketing_email: "1" }, TERAZ)).marketing_email).toBe(1);
    expect((await wersjeDoLogu(["marketing_email"], { wersja_marketing_email: String(t.wersja) }, TERAZ)).marketing_email).toBe(t.wersja);
    expect((await wersjeDoLogu(["marketing_email"], { wersja_marketing_email: "999" }, TERAZ)).marketing_email).toBe(t.wersja);
  });

  it("nieznany rodzaj treści jest odrzucany", async () => {
    await expect(opublikujWersje("nie_ma_takiej", { tytul: "x", tresc: "x", obowiazujeOd: OD, autor: "test" })).rejects.toThrow();
  });

  it("akceptacja umowy: tylko obowiązująca wersja, zapis logu i daty akceptacji", async () => {
    const inst = await db().instalator.create({ data: { nazwa: `Test umowy ${id}`, nip: `UM${id}`, aktywny: false } });
    instalatorId = inst.id;
    const u = await opublikujWersje(UMOWA_INSTALATORA, { tytul: "Umowa testowa", tresc: "Treść umowy testowej.", obowiazujeOd: OD, autor: "test" });
    utworzone.push(u.id);
    expect((await stanUmowy(inst.id, TERAZ)).zaakceptowana).toBe(false);

    const zla = await akceptujUmowe({ instalatorId: inst.id, trescId: "nieaktualna", uzytkownik: "jan@test.invalid", ip: "127.0.0.1", teraz: TERAZ });
    expect(zla.ok).toBe(false);

    expect(await akceptujUmowe({ instalatorId: inst.id, trescId: u.id, uzytkownik: "jan@test.invalid", ip: "127.0.0.1", teraz: TERAZ })).toEqual({ ok: true });
    // Ponowna akceptacja nie dubluje wpisu.
    expect(await akceptujUmowe({ instalatorId: inst.id, trescId: u.id, uzytkownik: "jan@test.invalid", ip: "127.0.0.1", teraz: TERAZ })).toEqual({ ok: true });

    const stan = await stanUmowy(inst.id, TERAZ);
    expect(stan.zaakceptowana).toBe(true);
    expect(stan.akceptacje).toEqual([{ wersja: u.wersja, kiedy: TERAZ, uzytkownik: "jan@test.invalid", ip: "127.0.0.1" }]);
    expect((await db().instalator.findUniqueOrThrow({ where: { id: inst.id } })).umowaZaakceptowano).toEqual(TERAZ);
    expect(await db().logAudytu.count({ where: { obiektId: inst.id, akcja: "umowa.akceptacja" } })).toBe(1);

    // Nowa wersja umowy → wymagana ponowna akceptacja.
    const u2 = await opublikujWersje(UMOWA_INSTALATORA, { tytul: "Umowa testowa 2", tresc: "Zmieniona treść.", obowiazujeOd: OD, autor: "test" });
    utworzone.push(u2.id);
    expect((await stanUmowy(inst.id, TERAZ)).zaakceptowana).toBe(false);
    // Równoległe akceptacje (podwójne kliknięcie): unikalny klucz → wszystkie ok, jeden wpis.
    const rownolegle = await Promise.all(Array.from({ length: 4 }, () => akceptujUmowe({ instalatorId: inst.id, trescId: u2.id, uzytkownik: "jan@test.invalid", ip: "127.0.0.1", teraz: TERAZ })));
    expect(rownolegle.every((r) => r.ok)).toBe(true);
    expect(await db().akceptacjaUmowy.count({ where: { instalatorId: inst.id, trescId: u2.id } })).toBe(1);
  });
});
