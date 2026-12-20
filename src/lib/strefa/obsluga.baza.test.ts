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
  (await import("@/lib/centralka/baza")).ustawPomostoweTestowo({ ...(await import("@/lib/centralka/pomostowe")).domyslnePomostowe, wlaczony: false });
  const { domyslneWnioskow, domyslnePrzegladow, domyslneOpinii } = await import("@/lib/moduly/ustawienia");
  const { NIE_PRZEKAZANO_ATRAPA } = await import("@/lib/finansowanie/reguly");
  const { tokenZdjec } = await import("@/lib/pliki/token");
  const { MAKS_PLIKOW_ZAPYTANIA } = await import("@/lib/pliki/sygnatury");
  const trasaZdjec = await import("@/app/api/zdjecia/route");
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
  const ipA = `203.0.113.${1 + (parseInt(id.slice(0, 2), 16) % 100)}`, ipB = `198.51.100.${1 + (parseInt(id.slice(2, 4), 16) % 100)}`;
  const z = await db().zapytanie.create({
    data: {
      numer: `PCM-TD-${id.toUpperCase()}`, status: "OFERTA", imie: "Testowy", telefon: "500000000", email, kodPocztowy: "00-000", wojewodztwo: "testowe", kategoria: "test",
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
    for (const ip of [ipA, ipB]) await db().logAudytu.deleteMany({ where: { akcja: "strefa.nowyLink.prosba", zmiany: { path: ["ipKlucz"], equals: ip } } });
    await db().zapytanieSerwisowe.deleteMany({ where: { instalacja: { zapytanieId: zid } } });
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
    expect(po.instalacja).toMatchObject({ instalatorId: inst.id, urzadzenie: "Urządzenie testowe", demo: false });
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
    // Anulowane zapytanie serwisowe nie blokuje ponownego potwierdzenia – ten sam wiersz (unikalny klucz) wraca do „nowe”.
    expect(await przeglady.zmienSerwis(inst.id, s.id, { status: "ANULOWANE", umowiono: "", notatka: "klient odwołał" }, "inst")).toEqual({ ok: true });
    expect((await strefa.daneStrefy(z.id))!.przeglad!.serwis).toBeNull();
    expect(await przeglady.potwierdzPrzeglad(z.id)).toEqual({ ok: true });
    const wznowione = await db().zapytanieSerwisowe.findMany({ where: { instalacja: { zapytanieId: z.id } } });
    expect(wznowione).toHaveLength(1);
    expect(wznowione[0]).toMatchObject({ id: s.id, status: "NOWE", notatka: null });
    expect((await przeglady.zmienSerwis(obcy.id, s.id, { status: "WYKONANE", umowiono: "", notatka: "" }, "obcy")).ok).toBe(false);
    // Data wykonania z przyszłości (czas polski) odrzucona.
    expect(await przeglady.zmienSerwis(inst.id, s.id, { status: "WYKONANE", umowiono: "2027-01-10", notatka: "ok" }, "inst", new Date("2027-01-09T12:00:00Z"))).toEqual({ ok: false, blad: "Data wykonania przeglądu nie może być z przyszłości." });
    expect((await przeglady.zmienSerwis(inst.id, s.id, { status: "WYKONANE", umowiono: "2027-01-10", notatka: "ok" }, "inst", new Date("2027-01-15T12:00:00Z"))).ok).toBe(true);
    expect((await db().instalacja.findUniqueOrThrow({ where: { zapytanieId: z.id } })).ostatniPrzeglad?.toISOString().slice(0, 10)).toBe("2027-01-10");
    // Bez cofania z „wykonane”.
    expect((await przeglady.zmienSerwis(inst.id, s.id, { status: "NOWE", umowiono: "", notatka: "" }, "inst", new Date("2027-01-15T12:00:00Z"))).ok).toBe(false);
    expect((await db().zapytanieSerwisowe.findUniqueOrThrow({ where: { id: s.id } })).status).toBe("WYKONANE");
  });

  it("wniosek o dotację: lista z panelu, dokument klienta, obcy instalator bez dostępu", async () => {
    expect((await wnioski.rozpocznijWniosek(z.id, { rodzaj: "klient" })).ok).toBe(false); // moduł wyłączony
    expect((await zapiszModul("wnioski", { ...domyslneWnioskow, wlaczony: true, scenariusze: [{ klucz: "t", nazwa: "Test", dokumenty: [{ klucz: "d1", nazwa: "Dokument testowy", opis: "", dla: "klient", zrodlo: "test" }, { klucz: "d2", nazwa: "Dokument instalatora", opis: "", dla: "instalator", zrodlo: "test" }] }] }, "test")).ok).toBe(true);
    expect(await wnioski.rozpocznijWniosek(z.id, { rodzaj: "klient" })).toEqual({ ok: true });
    expect((await wnioski.ustawWniosek(z.id, { scenariusz: "t", etap: "zlozony", terminUzupelnienia: "", uwagi: "" }, { rodzaj: "instalator", instalatorId: obcy.id, email: "obcy" })).ok).toBe(false);
    expect(await wnioski.ustawWniosek(z.id, { scenariusz: "t", etap: "zlozony", terminUzupelnienia: "", uwagi: "" }, { rodzaj: "instalator", instalatorId: inst.id, email: "inst" })).toEqual({ ok: true });
    const pdf = new File([new TextEncoder().encode("%PDF-1.4 test")], "dok.pdf");
    expect((await wnioski.dodajDokument(z.id, "nie-ma", pdf, { rodzaj: "klient" })).ok).toBe(false);
    expect(await wnioski.dodajDokument(z.id, "d1", pdf, { rodzaj: "klient" })).toEqual({ ok: true });
    // Klient nie działa na pozycjach instalatora (ani plik, ani odhaczenie); instalator – tak.
    expect(await wnioski.dodajDokument(z.id, "d2", pdf, { rodzaj: "klient" })).toEqual({ ok: false, blad: "Ten dokument przygotowuje instalator." });
    expect((await wnioski.odhaczPozycje(z.id, "d2", true, { rodzaj: "klient" })).ok).toBe(false);
    expect(await wnioski.odhaczPozycje(z.id, "d2", true, { rodzaj: "instalator", instalatorId: inst.id, email: "inst" })).toEqual({ ok: true });
    const d = await strefa.daneStrefy(z.id);
    expect(d!.listaKlienta!.every((p) => p.gotowe)).toBe(true);
    expect(d!.zdjecia).toHaveLength(0); // dokument wniosku nie jest zdjęciem
  });

  it("limit i lista zdjęć nie obejmują dokumentów wniosku", async () => {
    const tokenZ = await tokenZdjec(z.id);
    await db().plik.createMany({ data: Array.from({ length: MAKS_PLIKOW_ZAPYTANIA }, (_, i) => ({ zapytanieId: z.id, rodzaj: "dokument_wniosku", nazwa: `d${i}.pdf`, typ: "application/pdf", rozmiar: 1, sha256: "x", klucz: `test-dok-${id}-${i}` })) });
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    const wyslij = async () => {
      const f = new FormData();
      f.set("t", tokenZ);
      f.set("plik", new File([png], "foto.png", { type: "image/png" }));
      const req = new Request("http://localhost/api/zdjecia", { method: "POST", body: f });
      const dl = (await req.clone().arrayBuffer()).byteLength;
      return trasaZdjec.POST(new Request("http://localhost/api/zdjecia", { method: "POST", body: f, headers: { "content-length": String(dl) } }));
    };
    expect((await wyslij()).status).toBe(200);
    expect((await strefa.daneStrefy(z.id))!.zdjecia).toHaveLength(1);
  });

  it("opinia raz, bez publikacji przy wyłączonym module; finansowanie ukryte bez parametrów", async () => {
    expect(await opinie.wystawOpinie(z.id, { ocena: "5", komentarz: "Dobrze" })).toEqual({ ok: true });
    expect((await opinie.wystawOpinie(z.id, { ocena: "4", komentarz: "" })).ok).toBe(false);
    const o = await db().opinia.findUniqueOrThrow({ where: { zapytanieId: z.id } });
    await opinie.moderujOpinie(o.id, { decyzja: "ZATWIERDZONA", powod: "" }, "nadzor");
    expect(o.demo).toBe(false);
    expect(await opinie.ocenaInstalatora(inst.id)).toBeNull();
    expect((await zapiszModul("opinie", { ...domyslneOpinii, wlaczony: true }, "test")).ok).toBe(true);
    expect(await opinie.ocenaInstalatora(inst.id)).toEqual({ srednia: 5, liczba: 1 });
    await db().opinia.update({ where: { id: o.id }, data: { demo: true } });
    expect(await opinie.ocenaInstalatora(inst.id)).toBeNull(); // opinie demo nie liczą się do oceny
    await db().opinia.update({ where: { id: o.id }, data: { demo: false } });
    expect((await zlozWniosekFinansowania(z.id, { kwota: "1000", okres: "12", zgoda: true }, null)).ok).toBe(false);
  });

  it("finansowanie z atrapą partnera: ukryte poza DEMO_MODE, w demo nic nie jest przekazywane", async () => {
    const pelne = {
      wlaczony: true, partner: "Partner testowy", rrsoProc: 1, oprocentowanieProc: 1, prowizjaProc: 0, okresyMies: [12], kwotaMinGrosze: null, kwotaMaxGrosze: null,
      przyklad: { kwotaKredytuGrosze: 1, okresMies: 1, liczbaRat: 1, rataGrosze: 1, oprocentowanieProc: 1, rrsoProc: 1, prowizjaGrosze: 0, calkowityKosztGrosze: 0, calkowitaKwotaDoZaplatyGrosze: 1, dataWyliczenia: "2026-12-01" },
    };
    expect((await zapiszModul("finansowanie", pelne, "test")).ok).toBe(true);
    vi.stubEnv("DEMO_MODE", "false");
    expect(await zlozWniosekFinansowania(z.id, { kwota: "1000", okres: "12", zgoda: true }, null)).toEqual({ ok: false, blad: "Finansowanie jest teraz niedostępne." });
    expect((await strefa.daneStrefy(z.id))!.finansowanie).toBe(false);
    vi.stubEnv("DEMO_MODE", "true");
    try {
      expect(await zlozWniosekFinansowania(z.id, { kwota: "1000", okres: "12", zgoda: true }, null)).toEqual({ ok: false, blad: NIE_PRZEKAZANO_ATRAPA });
      expect(await db().wniosekFinansowania.count({ where: { zapytanieId: z.id } })).toBe(0);
      expect(await db().wniosekFinansowania.count({ where: { zapytanieId: z.id, status: "PRZEKAZANY" } })).toBe(0);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("nowy link: limit na IP i na zapytanie (pod blokadą), ta sama odpowiedź", async () => {
    for (let i = 0; i < strefa.LIMIT_NOWEGO_LINKU_Z_IP_NA_GODZ; i++) expect(await strefa.wyslijNowyLink("PCM-NIE-MA", email, ipB)).toBe(false);
    expect(await strefa.wyslijNowyLink(z.numer, email, ipB)).toBe(false); // limit IP – mimo poprawnych danych
    expect(await db().logAudytu.count({ where: { akcja: "strefa.nowyLink", obiektId: z.id } })).toBe(0);
    const wyniki = await Promise.all(Array.from({ length: strefa.LIMIT_NOWEGO_LINKU_NA_ZAPYTANIE_NA_GODZ + 1 }, () => strefa.wyslijNowyLink(z.numer, email.toUpperCase(), ipA)));
    expect(wyniki.filter(Boolean)).toHaveLength(strefa.LIMIT_NOWEGO_LINKU_NA_ZAPYTANIE_NA_GODZ);
    expect(await db().logAudytu.count({ where: { akcja: "strefa.nowyLink", obiektId: z.id } })).toBe(strefa.LIMIT_NOWEGO_LINKU_NA_ZAPYTANIE_NA_GODZ);
  });

  it("wyłączenie przypomnień jednym kliknięciem zapisuje zgodę", async () => {
    expect(await przeglady.ustawPrzypomnienia(z.id, false, null)).toEqual({ ok: true });
    const d = await strefa.daneStrefy(z.id);
    expect(d!.zgodaPrzeglady).toBe(false);
    expect(d!.z.instalacja!.przypomnieniaWylaczone).not.toBeNull();
    // Wersja treści zgody z formularza (pole ukryte, po wersjeDoLogu) trafia do logu zgód.
    expect(await przeglady.ustawPrzypomnienia(z.id, true, null, 1)).toEqual({ ok: true });
    const zg = await db().zgoda.findFirst({ where: { zapytanieId: z.id, rodzaj: "przypomnienia_przeglady" }, orderBy: { kiedy: "desc" } });
    expect(zg).toMatchObject({ udzielona: true, wersjaTresci: 1 });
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
    // Wersja tokenu podbita: stary link pozostaje nieważny nawet bez znacznika anonimizacji.
    const po = await db().zapytanie.update({ where: { id: z.id }, data: { zanonimizowano: null } });
    expect(po.wersjaTokenuStrefy).toBe(1);
    expect(await strefa.zapytanieStrefy(t)).toBeNull();
    expect(await strefa.zapytanieStrefy(await tokenStrefy(z.id, 1))).toBe(z.id);
    await db().zapytanie.update({ where: { id: z.id }, data: { zanonimizowano: new Date() } });
    expect((await db().opinia.findUniqueOrThrow({ where: { zapytanieId: z.id } })).komentarz).toBeNull();
    expect((await db().instalacja.findUniqueOrThrow({ where: { zapytanieId: z.id } })).numerSeryjny).toBeNull();
    expect(await db().plik.count({ where: { zapytanieId: z.id, usunieto: null } })).toBe(0);
  });
});
