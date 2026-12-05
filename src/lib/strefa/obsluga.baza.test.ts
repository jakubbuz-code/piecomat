/**
 * Faza D na prawdziwej bazie: montaż → przypomnienie → potwierdzenie przeglądu → serwis, wniosek o dotację, opinia,
 * finansowanie, strefa klienta i RODO (eksport + anonimizacja obejmują nowe dane).
 * Uruchamiane przy DATABASE_URL (jak testy portfela); POMIN_TESTY_BAZY=1 pomija. Test przywraca ustawienia modułów i sprząta.
 */
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/pliki/katalog", () => ({ zapiszNaDysku: async () => `test-${randomUUID()}`, usunZDysku: async () => {}, czytajZDysku: async () => new Uint8Array() }));

const wlaczone = !!process.env.DATABASE_URL && process.env.POMIN_TESTY_BAZY !== "1";
const KLUCZE = ["moduly.przeglady", "moduly.wnioski", "moduly.opinie", "moduly.finansowanie"];

describe.runIf(wlaczone)("faza D – przepływ na bazie", async () => {
  const { db } = await import("@/lib/db");
  const { zapiszModul } = await import("@/lib/moduly/serwer");
  const { domyslneWnioskow, domyslnePrzegladow } = await import("@/lib/moduly/ustawienia");
  const przeglady = await import("@/lib/przeglady/serwer");
  const wnioski = await import("@/lib/wnioski/serwer");
  const opinie = await import("@/lib/opinie/serwer");
  const { zlozWniosekFinansowania } = await import("@/lib/finansowanie/serwer");
  const strefa = await import("@/lib/strefa/serwer");
  const { tokenStrefy } = await import("./token");
  const rodo = await import("@/lib/rodo/serwer");

  const zapisane = await db().konfiguracja.findMany({ where: { klucz: { in: KLUCZE } } });
  const id = randomUUID().slice(0, 8);
  const inst = await db().instalator.create({ data: { nazwa: `Test faza D ${id}`, nip: `TD${id}`, aktywny: true, statusKonta: "AKTYWNY", email: `inst-${id}@test.invalid` } });
  const obcy = await db().instalator.create({ data: { nazwa: `Obcy ${id}`, nip: `TO${id}`, aktywny: true, statusKonta: "AKTYWNY" } });
  const email = `klient-${id}@test.invalid`;
  const z = await db().zapytanie.create({
    data: {
      numer: `PCM-TD-${id}`, status: "OFERTA", imie: "Testowy", telefon: "500000000", email, kodPocztowy: "00-000", wojewodztwo: "testowe", kategoria: "test",
      daneDomu: {}, instalatorId: inst.id, przyjeto: new Date("2026-11-02T10:00:00Z"), utworzono: new Date("2026-11-01T10:00:00Z"),
      zgody: { create: [{ rodzaj: "przypomnienia_przeglady", udzielona: true, wersjaTresci: 1, formularz: "test" }] },
    },
  });

  afterAll(async () => {
    const zid = z.id;
    await db().opinia.deleteMany({ where: { zapytanieId: zid } });
    await db().wniosekFinansowania.deleteMany({ where: { zapytanieId: zid } });
    await db().wniosekDotacji.deleteMany({ where: { zapytanieId: zid } });
    await db().instalacja.deleteMany({ where: { zapytanieId: zid } });
    await db().plik.deleteMany({ where: { zapytanieId: zid } });
    await db().wiadomoscEmail.deleteMany({ where: { OR: [{ zapytanieId: zid }, { instalatorId: inst.id }] } });
    await db().zgoda.deleteMany({ where: { zapytanieId: zid } });
    await db().logAudytu.deleteMany({ where: { obiektId: zid } });
    await db().zapytanie.delete({ where: { id: zid } });
    await db().instalator.deleteMany({ where: { id: { in: [inst.id, obcy.id] } } });
    await db().konfiguracja.deleteMany({ where: { klucz: { in: KLUCZE } } });
    for (const k of zapisane) await db().konfiguracja.create({ data: k as never });
  });

  it("montaż zakończony zapisuje urządzenie, datę i instalatora; tylko przydzielony instalator", async () => {
    expect((await przeglady.zakonczMontaz(obcy.id, z.numer, { dataMontazu: "2026-12-01", urzadzenie: "Urządzenie testowe", numerSeryjny: "SN1" }, "obcy")).ok).toBe(false);
    expect((await przeglady.zakonczMontaz(inst.id, z.numer, { dataMontazu: "2999-01-01", urzadzenie: "Urządzenie testowe", numerSeryjny: "" }, "inst")).ok).toBe(false);
    const w = await przeglady.zakonczMontaz(inst.id, z.numer, { dataMontazu: "2026-12-01", urzadzenie: "Urządzenie testowe", numerSeryjny: "SN1" }, "inst");
    expect(w).toEqual({ ok: true });
    const po = await db().zapytanie.findUniqueOrThrow({ where: { id: z.id }, include: { instalacja: true } });
    expect(po.status).toBe("MONTAZ_ZAKONCZONY");
    expect(po.instalacja).toMatchObject({ instalatorId: inst.id, urzadzenie: "Urządzenie testowe" });
    expect((await przeglady.zakonczMontaz(inst.id, z.numer, { dataMontazu: "2026-12-01", urzadzenie: "Inne", numerSeryjny: "" }, "inst")).ok).toBe(false);
  });

  it("bez interwału (DTR ani panel) nie ma terminu ani przypomnień", async () => {
    expect((await zapiszModul("przeglady", { ...domyslnePrzegladow, wlaczony: true, dniPrzed: 500 }, "test")).ok).toBe(false); // poza zakresem
    expect((await zapiszModul("przeglady", { ...domyslnePrzegladow, wlaczony: true, dniPrzed: 365 }, "test")).ok).toBe(true);
    const przed = await db().przypomnieniePrzegladu.count({ where: { instalacja: { zapytanieId: z.id } } });
    await przeglady.wyslijPrzypomnieniaPrzegladow(new Date("2026-12-05T12:00:00Z"));
    expect(await db().przypomnieniePrzegladu.count({ where: { instalacja: { zapytanieId: z.id } } })).toBe(przed);
    expect((await przeglady.potwierdzPrzeglad(z.id)).ok).toBe(false);
  });

  it("przypomnienie raz (bez ponowień), potwierdzenie klienta tworzy zapytanie serwisowe", async () => {
    expect((await zapiszModul("przeglady", { ...domyslnePrzegladow, wlaczony: true, interwalDomyslnyMies: 12, dniPrzed: 365 }, "test")).ok).toBe(true);
    const teraz = new Date("2026-12-05T12:00:00Z");
    await przeglady.wyslijPrzypomnieniaPrzegladow(teraz);
    await przeglady.wyslijPrzypomnieniaPrzegladow(teraz);
    expect(await db().przypomnieniePrzegladu.count({ where: { instalacja: { zapytanieId: z.id } } })).toBe(1);
    expect(await db().zapytanieSerwisowe.count({ where: { instalacja: { zapytanieId: z.id } } })).toBe(0);
    expect(await przeglady.potwierdzPrzeglad(z.id)).toEqual({ ok: true });
    expect((await przeglady.potwierdzPrzeglad(z.id)).ok).toBe(false);
    const s = await db().zapytanieSerwisowe.findFirstOrThrow({ where: { instalacja: { zapytanieId: z.id } } });
    expect((await przeglady.zmienSerwis(obcy.id, s.id, { status: "WYKONANE", umowiono: "", notatka: "" }, "obcy")).ok).toBe(false);
    expect((await przeglady.zmienSerwis(inst.id, s.id, { status: "WYKONANE", umowiono: "2027-01-10", notatka: "ok" }, "inst")).ok).toBe(true);
    expect((await db().instalacja.findUniqueOrThrow({ where: { zapytanieId: z.id } })).ostatniPrzeglad?.toISOString().slice(0, 10)).toBe("2027-01-10");
  });

  it("wniosek o dotację: lista z panelu, dokument klienta, obcy instalator bez dostępu", async () => {
    expect((await wnioski.rozpocznijWniosek(z.id, { rodzaj: "klient" })).ok).toBe(false); // moduł wyłączony
    expect((await zapiszModul("wnioski", { ...domyslneWnioskow, wlaczony: true, scenariusze: [{ klucz: "t", nazwa: "Test", dokumenty: [{ klucz: "d1", nazwa: "Dokument testowy", opis: "", dla: "klient", zrodlo: "test" }] }] }, "test")).ok).toBe(true);
    expect(await wnioski.rozpocznijWniosek(z.id, { rodzaj: "klient" })).toEqual({ ok: true });
    expect((await wnioski.ustawWniosek(z.id, { scenariusz: "t", etap: "zlozony", terminUzupelnienia: "", uwagi: "" }, { rodzaj: "instalator", instalatorId: obcy.id, email: "obcy" })).ok).toBe(false);
    expect(await wnioski.ustawWniosek(z.id, { scenariusz: "t", etap: "zlozony", terminUzupelnienia: "", uwagi: "" }, { rodzaj: "instalator", instalatorId: inst.id, email: "inst" })).toEqual({ ok: true });
    const pdf = new File([new TextEncoder().encode("%PDF-1.4 test")], "dok.pdf");
    expect((await wnioski.dodajDokument(z.id, "nie-ma", pdf, { rodzaj: "klient" })).ok).toBe(false);
    expect(await wnioski.dodajDokument(z.id, "d1", pdf, { rodzaj: "klient" })).toEqual({ ok: true });
    const d = await strefa.daneStrefy(z.id);
    expect(d!.listaKlienta!.every((p) => p.gotowe)).toBe(true);
  });

  it("opinia raz, bez publikacji przy wyłączonym module; finansowanie ukryte bez parametrów", async () => {
    expect(await opinie.wystawOpinie(z.id, { ocena: "5", komentarz: "Dobrze" })).toEqual({ ok: true });
    expect((await opinie.wystawOpinie(z.id, { ocena: "4", komentarz: "" })).ok).toBe(false);
    const o = await db().opinia.findUniqueOrThrow({ where: { zapytanieId: z.id } });
    await opinie.moderujOpinie(o.id, { decyzja: "ZATWIERDZONA", powod: "" }, "nadzor");
    expect(await opinie.ocenaInstalatora(inst.id)).toBeNull();
    expect((await zlozWniosekFinansowania(z.id, { kwota: "1000", okres: "12", zgoda: true }, null)).ok).toBe(false);
  });

  it("wyłączenie przypomnień jednym kliknięciem zapisuje zgodę", async () => {
    expect(await przeglady.ustawPrzypomnienia(z.id, false, null)).toEqual({ ok: true });
    const d = await strefa.daneStrefy(z.id);
    expect(d!.zgodaPrzeglady).toBe(false);
    expect(d!.z.instalacja!.przypomnieniaWylaczone).not.toBeNull();
  });

  it("RODO: eksport zawiera nowe dane, anonimizacja je czyści i unieważnia strefę", async () => {
    const e = await rodo.eksportZapytania(z.id, "test");
    expect(e!.zapytania[0].montaz?.urzadzenie).toBe("Urządzenie testowe");
    expect(e!.zapytania[0].wniosekDotacji?.dokumenty).toHaveLength(1);
    expect(e!.zapytania[0].opinia?.komentarz).toBe("Dobrze");
    const t = await tokenStrefy(z.id);
    expect(await strefa.zapytanieStrefy(t)).toBe(z.id);
    await rodo.anonimizujOsobe(email, "test", "test");
    expect(await strefa.zapytanieStrefy(t)).toBeNull();
    expect((await db().opinia.findUniqueOrThrow({ where: { zapytanieId: z.id } })).komentarz).toBeNull();
    expect((await db().instalacja.findUniqueOrThrow({ where: { zapytanieId: z.id } })).numerSeryjny).toBeNull();
    expect(await db().plik.count({ where: { zapytanieId: z.id, usunieto: null } })).toBe(0);
  });
});
