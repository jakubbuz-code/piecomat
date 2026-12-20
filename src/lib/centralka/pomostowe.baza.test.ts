/**
 * Połączenia pomostowe na prawdziwej bazie: termin 48 h i SMS przy przydziale, min. prób przed „kontakt stracony”,
 * przekazania i limit (kolejka konsultanta), kontakt i opłata dopiero przy „spotkanie umówione” (tryb za_spotkanie),
 * opłata „za rozmowę”, sprzeczności i blokada, webhook połączeń przychodzących (podpis, routing, idempotencja),
 * pytanie „Czy instalator był?” i RODO (usunięcie nagrań).
 * Ustawienia modułu i centralki – nadpisane w tym pliku (bez zmiany globalnego wpisu w Konfiguracja), portfel –
 * włączony atrapą scalPortfel z ceną tylko dla firm testowych.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { polaczTestowo } from "@/lib/testy/baza";
import type { Wiadomosc } from "@/lib/email/serwer";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ db: () => p, bazaDostepna: () => true }));
vi.mock("@/lib/portfel/ustawienia", async (oryg) => ({
  ...(await oryg<typeof import("@/lib/portfel/ustawienia")>()),
  // Rozliczenia włączone bez ceny ogólnej: płacą firmy z ceną firmy (kwoty testowe); firma bez ceny = „cena do ustalenia w umowie” – blokada.
  scalPortfel: () => ({ wlaczony: true, cenaZapytaniaGrosze: null, blokadaUjemnegoSalda: false, progNiskiegoSaldaGrosze: null }),
}));
vi.mock("@/lib/zgody/umowa", () => ({ stanUmowy: async () => ({ aktualna: null, zaakceptowana: true, akceptacje: [] }) }));
const wyslane: Wiadomosc[] = [];
vi.mock("@/lib/email/serwer", async (oryg) => ({
  ...(await oryg<typeof import("@/lib/email/serwer")>()),
  wyslijEmail: async (w: Wiadomosc) => { wyslane.push(w); return { ok: true, id: null, odpowiedz: "test" }; },
}));

const p = await polaczTestowo();
const baza = await import("./baza");
const pb = await import("./pomostoweBaza");
const pk = await import("./potwierdzenieBaza");
const { domyslnePomostowe } = await import("./pomostowe");
const { atrapaOperatora, podpiszWebhookAtrapy, NAGLOWEK_PODPISU } = await import("./operator");
const { przyjmijZapytanie } = await import("@/lib/leady/przyjmij");
const { zaleznosciProdukcyjne } = await import("@/lib/leady/serwer");
const { przekazDalej, rozpocznijPrzydzial } = await import("@/lib/czasReakcji/serwer");
const { kolejkaZBazy } = await import("@/lib/przydzialy/serwer");
const { zmienStatus } = await import("@/lib/zapytania/obsluga");
const { anonimizujOsobe } = await import("@/lib/rodo/serwer");

const U = { ...domyslnePomostowe, wlaczony: true };
const SEKRET = "sekret-operatora-testowy-0123456789";
const sms: { telefon: string; tresc: string }[] = [];
const smsSpy = { wyslij: async (telefon: string, tresc: string) => { sms.push({ telefon, tresc }); } };

// Osobne „województwo” na każdy test – kolejki przydziałów testów nie mieszają się.
let woj = { id: "", nazwa: "" };
const wojewodztwa: string[] = [];
async function noweWojewodztwo() {
  woj = { id: `T${randomUUID().slice(0, 8)}`, nazwa: `testowe-${randomUUID().slice(0, 8)}` };
  await p!.wojewodztwo.create({ data: woj });
  wojewodztwa.push(woj.id);
}
const firmy: string[] = [];
const zapytania: string[] = [];

beforeAll(async () => {
  if (!p) return;
  vi.stubEnv("NUMER_PIECOMATU", "123456789");
  vi.stubEnv("OPERATOR_POLACZEN_SEKRET", SEKRET);
  baza.ustawCentralkeTestowo({ wlaczony: true, nagrywanie: true, komunikatNagrywania: "Rozmowa jest nagrywana w celu obsługi zapytania.", sekretWebhooka: null });
});
beforeEach(async () => { if (p) await noweWojewodztwo(); });

afterAll(async () => {
  vi.unstubAllEnvs();
  if (!p) return;
  const w = { zapytanieId: { in: zapytania } };
  await p.sprzecznoscPolaczenia.deleteMany({ where: { instalatorId: { in: firmy } } });
  await p.potwierdzenieKlienta.deleteMany({ where: w });
  await p.wynikKontaktu.deleteMany({ where: w });
  // Księga jest niezmienialna (trigger); sprzątanie wyłącza trigger tylko wewnątrz tej transakcji (jak portfel/ksiega.test.ts).
  await p.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`ALTER TABLE "WpisPortfela" DISABLE TRIGGER "WpisPortfela_niezmienialny"`);
    await tx.wpisPortfela.deleteMany({ where: { instalatorId: { in: firmy } } });
    await tx.$executeRawUnsafe(`ALTER TABLE "WpisPortfela" ENABLE TRIGGER "WpisPortfela_niezmienialny"`);
  });
  await p.polaczenieTelefoniczne.deleteMany({ where: w });
  await p.dostarczenie.deleteMany({ where: w });
  await p.przydzialZapytania.deleteMany({ where: w });
  await p.zgoda.deleteMany({ where: w });
  await p.logAudytu.deleteMany({ where: { obiektId: { in: [...zapytania, ...firmy] } } });
  await p.zapytanie.deleteMany({ where: { id: { in: zapytania } } });
  await p.przydzial.deleteMany({ where: { instalatorId: { in: firmy } } });
  await p.polaczenieCrm.deleteMany({ where: { instalatorId: { in: firmy } } });
  await p.instalator.deleteMany({ where: { id: { in: firmy } } });
  await p.wojewodztwo.deleteMany({ where: { id: { in: wojewodztwa } } });
  await p.$disconnect();
});

let nr = 0;
async function firma(o: { kolejnosc?: number; cena?: number | null; email?: string | null } = {}) {
  const id = `test-pom-${randomUUID()}`;
  nr++;
  await p!.instalator.create({ data: { id, nazwa: `Firma pomostowa ${nr}`, nip: `P${randomUUID().slice(0, 12)}`, aktywny: true, statusKonta: "AKTYWNY", telefon: `50010${String(nr).padStart(4, "0")}`, email: o.email === undefined ? `firma${nr}@example.com` : o.email, cenaZapytaniaGrosze: o.cena ?? null } });
  firmy.push(id);
  if (o.kolejnosc != null) await p!.przydzial.create({ data: { instalatorId: id, wojewodztwoId: woj.id, kolejnosc: o.kolejnosc } });
  return id;
}

const losowyTelefon = () => `7${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;

async function noweZapytanie(pierwsza: string, teraz: Date, telefon = losowyTelefon()) {
  const zal = { ...zaleznosciProdukcyjne(), przydziel: () => pierwsza, teraz: () => teraz, poPrzydziale: (z: string, i: string, t: Date) => rozpocznijPrzydzial(z, i, t, smsSpy) };
  const w = await przyjmijZapytanie({
    imie: "Halina", telefon, email: "halina@example.com", kodPocztowy: "34-400", wojewodztwo: woj.nazwa, powiat: "nowotarski", gmina: "Nowy Targ",
    kategoria: null, produktSlug: null, wersja: null, termin: "pilne", daneDomu: {}, wynikDoboru: null, bom: null, wycena: null, zrodlo: {}, ip: null,
    zgody: [{ rodzaj: "kontakt_telefoniczny", udzielona: true, wersjaTresci: 1 }],
  }, zal);
  if (w.rodzaj !== "przyjete") throw new Error(w.rodzaj);
  zapytania.push(w.zapytanie.id);
  return { z: w.zapytanie, zal, telefon };
}

/** Połączenie z panelu i jego wynik (atrapa operatora, zdarzenia jak z webhooka). */
async function rozmowa(instalatorId: string, numer: string, teraz: Date, czas: number | null, nagranie?: string) {
  const w = await baza.zadzwon(p!, { instalatorId, numer, kto: "instalator@test", operator: atrapaOperatora, teraz });
  if (!w.ok) throw new Error(w.blad);
  const pol = await p!.polaczenieTelefoniczne.findUniqueOrThrow({ where: { id: w.id } });
  const id = pol.zewnetrzneId;
  if (czas == null) await baza.obsluzZdarzenie(p!, { idPolaczenia: id, status: "NIEODEBRANE", kiedy: teraz }, atrapaOperatora);
  else {
    await baza.obsluzZdarzenie(p!, { idPolaczenia: id, status: "ODEBRANE", kiedy: teraz }, atrapaOperatora);
    await baza.obsluzZdarzenie(p!, { idPolaczenia: id, status: "ZAKONCZONE", kiedy: new Date(teraz.getTime() + czas * 1000), czasSekund: czas, ...(nagranie ? { nagranieUrl: nagranie } : {}) }, atrapaOperatora);
  }
  return pol;
}

const godz = (t: Date, h: number) => new Date(t.getTime() + h * 3_600_000);

describe.skipIf(!p)("połączenia pomostowe – baza", () => {
  it("pełny przebieg za_spotkanie: SMS i 48 h, min. prób, przekazanie, kontakt i opłata dopiero przy spotkaniu", async () => {
    baza.ustawPomostoweTestowo(U);
    const a = await firma({ kolejnosc: 1, cena: 100 }), b = await firma({ kolejnosc: 2, cena: 2500 });
    const t0 = new Date();
    const { z, zal, telefon } = await noweZapytanie(a, t0);

    // Przydział: termin 48 h zegarowo i SMS z nazwą firmy i numerem Piecomatu.
    const prz = await p!.przydzialZapytania.findFirstOrThrow({ where: { zapytanieId: z.id, instalatorId: a } });
    expect(prz.termin!.getTime() - prz.przydzielono.getTime()).toBe(48 * 3_600_000);
    expect(sms.filter((s) => s.telefon === `+48${telefon}`).map((s) => s.tresc)).toEqual([expect.stringContaining(`firma Firma pomostowa ${nr - 1} z numeru Piecomatu +48123456789`)]);

    // Bez przyjęcia: „Przyjmij” zablokowane, kontakt ukryty, dzwonić można.
    expect(await zmienStatus(a, z.numer, "PRZYJETE", "instalator@test")).toMatchObject({ ok: false, blad: expect.stringMatching(/pomostowych/) });
    await rozmowa(a, z.numer, godz(t0, 0.1), null);
    expect(await pb.oznaczStracony({ instalatorId: a, numer: z.numer, powod: "brak_kontaktu", opis: "", kto: "a@test", zal })).toMatchObject({ ok: false, blad: expect.stringMatching(/Brakuje: 2/) });
    expect(await pb.oznaczStracony({ instalatorId: a, numer: z.numer, powod: "rezygnacja_klienta", opis: "", kto: "a@test", zal })).toMatchObject({ ok: false, blad: expect.stringMatching(/odebranej rozmowy/) });
    expect(await pb.oznaczSpotkanie({ instalatorId: a, numer: z.numer, termin: godz(t0, 72), kto: "a@test", teraz: t0, zal })).toMatchObject({ ok: false, blad: expect.stringMatching(/odebranej rozmowy/) });
    // Dwie kolejne próby w odstępach ≥ 2 h (szybkie ponowienie nie liczy się jako nowa próba).
    await rozmowa(a, z.numer, godz(t0, 0.5), null);
    await rozmowa(a, z.numer, godz(t0, 2.2), null);
    expect(await pb.oznaczStracony({ instalatorId: a, numer: z.numer, powod: "brak_kontaktu", opis: "", kto: "a@test", zal })).toMatchObject({ ok: false, blad: expect.stringMatching(/Brakuje: 1/) });
    await rozmowa(a, z.numer, godz(t0, 4.5), null);
    expect(await pb.oznaczStracony({ instalatorId: a, numer: z.numer, powod: "brak_kontaktu", opis: "", kto: "a@test", zal })).toEqual({ ok: true, nowy: b });

    // Zapytanie u kolejnej firmy, przydział A zamknięty jako STRACONY, SMS o nowej firmie.
    const po = await p!.zapytanie.findUniqueOrThrow({ where: { id: z.id } });
    expect(po).toMatchObject({ status: "PRZYDZIELONE", instalatorId: b });
    expect((await p!.przydzialZapytania.findFirstOrThrow({ where: { zapytanieId: z.id, instalatorId: a } })).wynik).toBe("STRACONY");
    expect(sms.filter((s) => s.telefon === `+48${telefon}`)).toHaveLength(2);
    expect(await pb.oznaczStracony({ instalatorId: a, numer: z.numer, powod: "brak_kontaktu", opis: "", kto: "a@test", zal })).toMatchObject({ ok: false, blad: "Nie znaleziono zapytania." });

    // Firma B: rozmowa nagrana; przed spotkaniem – brak opłaty i kontaktu.
    const t1 = new Date();
    const pol = await rozmowa(b, z.numer, t1, 140, "https://operator.example/nagrania/1.mp3");
    expect(await p!.polaczenieTelefoniczne.findUniqueOrThrow({ where: { id: pol.id } })).toMatchObject({ nagrywane: true, nagranieUrl: "https://operator.example/nagrania/1.mp3", odebrane: true });
    expect(await p!.wpisPortfela.count({ where: { instalatorId: b } })).toBe(0);
    expect((await p!.zapytanie.findUniqueOrThrow({ where: { id: z.id } })).status).toBe("PRZYDZIELONE");

    wyslane.length = 0;
    const termin = godz(t1, 50);
    expect(await pb.oznaczSpotkanie({ instalatorId: b, numer: z.numer, termin, kto: "b@test", zal })).toEqual({ ok: true });
    const pz = await p!.zapytanie.findUniqueOrThrow({ where: { id: z.id } });
    expect(pz.status).toBe("OGLEDZINY");
    expect(pz.przyjeto).not.toBeNull();
    const wpisy = await p!.wpisPortfela.findMany({ where: { instalatorId: b } });
    expect(wpisy.map((w) => [w.rodzaj, w.kwotaGrosze])).toEqual([["OPLATA_ZAPYTANIE", -2500]]);
    expect(await p!.wynikKontaktu.findFirstOrThrow({ where: { zapytanieId: z.id, instalatorId: b } })).toMatchObject({ wynik: "SPOTKANIE_UMOWIONE", terminSpotkania: termin });
    // E-maile: klient i firma; do firmy – telefon klienta i adres instalacji.
    const doFirmy = wyslane.find((w) => w.szablon === "spotkanie_instalatora")!;
    expect(doFirmy.do).toBe(`firma${nr}@example.com`);
    expect(doFirmy.tekst).toContain(telefon.replace(/(\d{3})(\d{3})(\d{3})/, "$1 $2 $3"));
    expect(doFirmy.tekst).toContain("34-400");
    expect(wyslane.find((w) => w.szablon === "spotkanie_klienta")?.do).toBe("halina@example.com");
    // Drugi raz – odmowa, bez drugiej opłaty.
    expect(await pb.oznaczSpotkanie({ instalatorId: b, numer: z.numer, termin, kto: "b@test", zal })).toMatchObject({ ok: false });
    expect(await p!.wpisPortfela.count({ where: { instalatorId: b } })).toBe(1);
  });

  it("termin 48 h i limit przekazań: po wyczerpaniu – kolejka konsultanta", async () => {
    baza.ustawPomostoweTestowo({ ...U, maksPrzekazan: 1 });
    const a = await firma({ kolejnosc: 11 }), b = await firma({ kolejnosc: 12 });
    await firma({ kolejnosc: 13 });
    const t0 = new Date();
    const { z, zal } = await noweZapytanie(a, t0);
    // Po terminie dzwonić już nie można (zanim cron przekaże zapytanie dalej).
    expect(await baza.zadzwon(p!, { instalatorId: a, numer: z.numer, kto: "a@test", operator: atrapaOperatora, teraz: godz(t0, 49) })).toMatchObject({ ok: false, blad: expect.stringMatching(/Termin/) });
    // Cron po terminie (sprawdzTerminy → przekazDalej „WYGASLY”).
    expect(await przekazDalej(z.id, "WYGASLY", { ...zal, teraz: () => godz(t0, 49) })).toEqual({ nowy: b });
    // Firma B: odebrana rozmowa, klient rezygnuje → limit przekazań (1) wyczerpany → konsultant.
    await rozmowa(b, z.numer, new Date(), 45);
    expect(await pb.oznaczStracony({ instalatorId: b, numer: z.numer, powod: "rezygnacja_klienta", opis: "", kto: "b@test", zal })).toEqual({ ok: true, nowy: null });
    expect(await p!.zapytanie.findUniqueOrThrow({ where: { id: z.id } })).toMatchObject({ status: "DO_RECZNEGO_PRZYDZIALU", instalatorId: null });
    const log = await p!.logAudytu.findFirstOrThrow({ where: { obiektId: z.id, akcja: "zapytanie.przekazanie" }, orderBy: { kiedy: "desc" } });
    expect(log.zmiany).toMatchObject({ powod: "STRACONY", do: "kolejka konsultanta" });
  });

  it("za_rozmowe: opłata po pierwszej rozmowie ≥ N s, jednorazowo", async () => {
    baza.ustawPomostoweTestowo({ ...U, trybRozliczeniaLeada: "za_rozmowe", minSekundRozmowy: 60 });
    const a = await firma({ kolejnosc: 21, cena: 1000 });
    const { z } = await noweZapytanie(a, new Date());
    await rozmowa(a, z.numer, new Date(), 30);
    expect(await p!.wpisPortfela.count({ where: { instalatorId: a } })).toBe(0);
    await rozmowa(a, z.numer, new Date(), 90);
    await rozmowa(a, z.numer, new Date(), 120);
    expect((await p!.wpisPortfela.findMany({ where: { instalatorId: a } })).map((w) => w.kwotaGrosze)).toEqual([-1000]);
  });

  it("za_przyjecie: dotychczasowe przyjęcie z opłatą, dzwonienie dopiero po przyjęciu, przydział trwa do spotkania", async () => {
    baza.ustawPomostoweTestowo({ ...U, trybRozliczeniaLeada: "za_przyjecie" });
    const a = await firma({ kolejnosc: 31, cena: 700 });
    const { z, zal } = await noweZapytanie(a, new Date());
    expect(await baza.zadzwon(p!, { instalatorId: a, numer: z.numer, kto: "a@test", operator: atrapaOperatora })).toMatchObject({ ok: false, blad: expect.stringMatching(/po przyjęciu/) });
    expect(await pb.oznaczSpotkanie({ instalatorId: a, numer: z.numer, termin: godz(new Date(), 30), kto: "a@test", zal })).toMatchObject({ ok: false, blad: "Najpierw przyjmij zapytanie." });
    expect(await zmienStatus(a, z.numer, "PRZYJETE", "a@test")).toMatchObject({ ok: true });
    expect((await p!.wpisPortfela.findMany({ where: { instalatorId: a } })).map((w) => w.kwotaGrosze)).toEqual([-700]);
    expect((await p!.przydzialZapytania.findFirstOrThrow({ where: { zapytanieId: z.id } })).wynik).toBe("AKTYWNY");
    await rozmowa(a, z.numer, new Date(), 80);
    expect(await pb.oznaczSpotkanie({ instalatorId: a, numer: z.numer, termin: godz(new Date(), 30), kto: "a@test", zal })).toEqual({ ok: true });
    expect(await p!.wpisPortfela.count({ where: { instalatorId: a } })).toBe(1);
    expect((await p!.przydzialZapytania.findFirstOrThrow({ where: { zapytanieId: z.id } })).wynik).toBe("SPOTKANIE");
  });

  it("moduł pomostowy wyłączony: przyjęcie bezpłatne, opłata raz przy „Oględziny” (umówione spotkanie)", async () => {
    baza.ustawPomostoweTestowo({ ...U, wlaczony: false });
    const a = await firma({ kolejnosc: 91, cena: 1500 });
    const { z } = await noweZapytanie(a, new Date());
    expect(await zmienStatus(a, z.numer, "PRZYJETE", "a@test")).toMatchObject({ ok: true });
    expect(await p!.wpisPortfela.count({ where: { instalatorId: a } })).toBe(0);
    expect(await zmienStatus(a, z.numer, "KONTAKT", "a@test")).toMatchObject({ ok: true });
    expect(await p!.wpisPortfela.count({ where: { instalatorId: a } })).toBe(0);
    expect(await zmienStatus(a, z.numer, "OGLEDZINY", "a@test")).toMatchObject({ ok: true });
    expect((await p!.wpisPortfela.findMany({ where: { instalatorId: a } })).map((w) => w.kwotaGrosze)).toEqual([-1500]);
    // Powrót do „Oględzin” nie pobiera drugi raz.
    expect(await zmienStatus(a, z.numer, "OFERTA", "a@test")).toMatchObject({ ok: true });
    expect(await zmienStatus(a, z.numer, "OGLEDZINY", "a@test")).toMatchObject({ ok: true });
    expect(await p!.wpisPortfela.count({ where: { instalatorId: a } })).toBe(1);
  });

  it("cena za umówione spotkanie nieustalona (null) przy włączonych rozliczeniach: przyjęcie i spotkanie zablokowane", async () => {
    baza.ustawPomostoweTestowo({ ...U, wlaczony: false });
    const a = await firma({ kolejnosc: 92 });
    const { z } = await noweZapytanie(a, new Date());
    expect(await zmienStatus(a, z.numer, "PRZYJETE", "a@test")).toEqual({ ok: false, blad: expect.stringMatching(/do ustalenia w umowie/) });
    expect((await p!.zapytanie.findUniqueOrThrow({ where: { id: z.id } })).status).toBe("PRZYDZIELONE");
    baza.ustawPomostoweTestowo(U);
    const b = await firma({ kolejnosc: 93 });
    const n = await noweZapytanie(b, new Date());
    await rozmowa(b, n.z.numer, new Date(), 70);
    expect(await pb.oznaczSpotkanie({ instalatorId: b, numer: n.z.numer, termin: godz(new Date(), 30), kto: "b@test", zal: n.zal })).toEqual({ ok: false, blad: expect.stringMatching(/do ustalenia w umowie/) });
    expect(await p!.wpisPortfela.count({ where: { instalatorId: { in: [a, b] } } })).toBe(0);
  });

  it("sprzeczności: 1 = ostrzeżenie (e-mail), 2 = blokada przydziałów; zdjęcie blokady", async () => {
    baza.ustawPomostoweTestowo(U);
    const a = await firma({ kolejnosc: 41 });
    const pol: string[] = [];
    for (let i = 0; i < 2; i++) {
      const { z, zal } = await noweZapytanie(a, new Date());
      pol.push((await rozmowa(a, z.numer, new Date(), 200)).id);
      expect(await pb.oznaczStracony({ instalatorId: a, numer: z.numer, powod: "rezygnacja_klienta", opis: "", kto: "a@test", zal })).toMatchObject({ ok: true });
    }
    wyslane.length = 0;
    expect(await pb.oznaczSprzecznosc({ polaczenieId: pol[0], opis: "krótko", kto: "nadzor@test" })).toMatchObject({ ok: false });
    expect(await pb.oznaczSprzecznosc({ polaczenieId: pol[0], opis: "Klient umówił się na czwartek 10:00", kto: "nadzor@test" })).toEqual({ ok: true, skutek: "ostrzezenie", liczba: 1 });
    expect(wyslane.map((w) => w.szablon)).toEqual(["ostrzezenie_sprzecznosc"]);
    expect(await pb.oznaczSprzecznosc({ polaczenieId: pol[0], opis: "Klient umówił się na czwartek 10:00", kto: "nadzor@test" })).toMatchObject({ ok: false });
    expect(await pb.oznaczSprzecznosc({ polaczenieId: pol[1], opis: "Rozmowa kończy się ustaleniem terminu", kto: "nadzor@test" })).toEqual({ ok: true, skutek: "blokada", liczba: 2 });
    expect((await p!.instalator.findUniqueOrThrow({ where: { id: a } })).zablokowanoPrzydzialy).not.toBeNull();
    expect(await kolejkaZBazy(woj.nazwa, null, null)).not.toContain(a);
    // Zablokowana firma nie dzwoni (także przy zapytaniach, które już ma).
    const z3 = await p!.zapytanie.create({ data: { numer: `TEST-P-${randomUUID().slice(0, 8)}`, imie: "X", telefon: losowyTelefon(), kodPocztowy: "00-001", daneDomu: {}, instalatorId: a, status: "PRZYJETE", przyjeto: new Date() } });
    zapytania.push(z3.id);
    expect(await baza.zadzwon(p!, { instalatorId: a, numer: z3.numer, kto: "a@test", operator: atrapaOperatora })).toEqual({ ok: false, blad: baza.BLOKADA });
    expect(await pb.zdejmijBlokade({ instalatorId: a, kto: "nadzor@test", uzasadnienie: "Wyjaśnione z firmą" })).toEqual({ ok: true });
    expect(await kolejkaZBazy(woj.nazwa, null, null)).toContain(a);
  });

  it("webhook połączenia przychodzącego: podpis, routing do przydzielonej firmy, idempotencja, konsultant", async () => {
    baza.ustawPomostoweTestowo(U);
    const a = await firma({ kolejnosc: 51, cena: 100 });
    const { z, telefon } = await noweZapytanie(a, new Date());
    const { POST } = await import("@/app/api/centralka/przychodzace/route");
    const wyslij = (o: object, sekret = SEKRET) => {
      const body = JSON.stringify(o);
      return POST(new Request("http://localhost/api/centralka/przychodzace", { method: "POST", body, headers: { "content-type": "application/json", [NAGLOWEK_PODPISU]: podpiszWebhookAtrapy(sekret, body) } }));
    };
    const id = `atrapa-in-${randomUUID()}`;
    const e = { idPolaczenia: id, numerDzwoniacego: `+48 ${telefon}`, kiedy: new Date().toISOString() };
    expect((await wyslij(e, "zly-sekret-0123456789abcdef")).status).toBe(401);
    expect((await wyslij({ ...e, dodatkowe: 1 })).status).toBe(422);
    const r1 = await (await wyslij(e)).json();
    const inst = await p!.instalator.findUniqueOrThrow({ where: { id: a } });
    expect(r1).toMatchObject({ akcja: "polacz", numer: `+48${inst.telefon}`, komunikatNagrywania: expect.stringContaining("nagrywana") });
    const r2 = await (await wyslij(e)).json();
    expect(r2.polaczenieId).toBe(r1.polaczenieId);
    expect(await p!.polaczenieTelefoniczne.count({ where: { zewnetrzneId: id } })).toBe(1);
    expect(await p!.polaczenieTelefoniczne.findUniqueOrThrow({ where: { zewnetrzneId: id } })).toMatchObject({ zapytanieId: z.id, instalatorId: a, kierunek: "przychodzace" });
    // Statusy tej rozmowy idą zwykłym webhookiem statusu – odebrana rozmowa liczy się do „spotkanie umówione”.
    await baza.obsluzZdarzenie(p!, { idPolaczenia: id, status: "ZAKONCZONE", kiedy: new Date(), czasSekund: 65 }, atrapaOperatora);
    expect(await pb.oznaczSpotkanie({ instalatorId: a, numer: z.numer, termin: godz(new Date(), 24), kto: "a@test" })).toEqual({ ok: true });
    // Nieznany numer → konsultant.
    expect(await (await wyslij({ ...e, idPolaczenia: `atrapa-in-${randomUUID()}`, numerDzwoniacego: "+48600000001" })).json()).toMatchObject({ akcja: "konsultant" });
  });

  it("„Czy instalator był?”: e-mail po terminie, odpowiedź jednorazowa, wynik zapisany", async () => {
    baza.ustawPomostoweTestowo(U);
    const a = await firma({ kolejnosc: 61, cena: 100 });
    const { z, zal } = await noweZapytanie(a, new Date());
    await rozmowa(a, z.numer, new Date(), 70);
    const termin = godz(new Date(), 2);
    expect(await pb.oznaczSpotkanie({ instalatorId: a, numer: z.numer, termin, kto: "a@test", zal })).toEqual({ ok: true });
    wyslane.length = 0;
    expect(await pb.wyslijPytaniaOWizyte(godz(termin, 24 * 2), 50, z.id)).toBe(0); // za wcześnie (3 dni)
    expect(await pb.wyslijPytaniaOWizyte(godz(termin, 24 * 3 + 1), 50, z.id)).toBe(1);
    expect(await pb.wyslijPytaniaOWizyte(godz(termin, 24 * 4), 50, z.id)).toBe(0); // raz
    const link = wyslane[0].tekst.match(/\/wizyta\/([A-Za-z0-9_-]+)/)![1];
    expect(await pb.odpowiedzOWizyte("zly-token-zly-token-zly", true)).toMatchObject({ ok: false });
    expect(await pb.odpowiedzOWizyte(link, false)).toEqual({ ok: true });
    expect(await pb.odpowiedzOWizyte(link, true)).toMatchObject({ ok: false });
    expect(await p!.wynikKontaktu.findFirstOrThrow({ where: { zapytanieId: z.id } })).toMatchObject({ wizytaPotwierdzona: false });
  });

  it("potwierdzenie przez klienta: po spotkaniu NIE = spór i wstrzymana opłata; po „stracony” „umówiliśmy się” = podejrzenie obejścia; token jednorazowy i wygasa", async () => {
    baza.ustawPomostoweTestowo(U);
    const a = await firma({ kolejnosc: 71, cena: 5000 });
    const b = await firma({ kolejnosc: 72, cena: 5000 });
    const { z, zal } = await noweZapytanie(a, new Date());
    await rozmowa(a, z.numer, new Date(), 60);
    wyslane.length = 0;
    expect(await pb.oznaczSpotkanie({ instalatorId: a, numer: z.numer, termin: godz(new Date(), 24), kto: "a@test", zal })).toEqual({ ok: true });
    const email = wyslane.find((x) => x.szablon === "potwierdzenie_spotkania");
    expect(email?.do).toBe("halina@example.com");
    const token = email!.tekst.match(/\/potwierdz\/([A-Za-z0-9_-]+)/)![1];
    expect(await pk.odpowiedzNaPotwierdzenie(token, "umowilismy_sie")).toMatchObject({ ok: false, blad: "Wybierz odpowiedź." });
    expect(await pk.odpowiedzNaPotwierdzenie(token, "nikt_nie_dzwonil")).toEqual({ ok: true });
    expect(await pk.odpowiedzNaPotwierdzenie(token, "tak_termin")).toMatchObject({ ok: false });
    const pot = await p!.potwierdzenieKlienta.findFirstOrThrow({ where: { zapytanieId: z.id } });
    expect(pot).toMatchObject({ rodzaj: "spotkanie", odpowiedz: "nikt_nie_dzwonil", spor: true, oplataWstrzymana: true, emailWyslano: true, smsWyslano: true });
    expect(await pk.rozpatrzPotwierdzenie({ id: pot.id, kto: "nadzor@test", uzasadnienie: "Rozmowa z klientem i firmą." })).toEqual({ ok: true });
    expect(await pk.rozpatrzPotwierdzenie({ id: pot.id, kto: "nadzor@test", uzasadnienie: "Drugi raz." })).toMatchObject({ ok: false });

    // „Kontakt stracony” → pytanie do klienta; „umówiliśmy się” = podejrzenie obejścia, widoczne we wskaźnikach.
    const { z: z2, zal: zal2 } = await noweZapytanie(a, new Date());
    await rozmowa(a, z2.numer, new Date(), 40);
    wyslane.length = 0;
    expect(await pb.oznaczStracony({ instalatorId: a, numer: z2.numer, powod: "rezygnacja_klienta", opis: "", kto: "a@test", zal: zal2 })).toMatchObject({ ok: true });
    const t2 = wyslane.find((x) => x.szablon === "potwierdzenie_kontaktu")!.tekst.match(/\/potwierdz\/([A-Za-z0-9_-]+)/)![1];
    expect(await pk.odpowiedzNaPotwierdzenie(t2, "umowilismy_sie")).toEqual({ ok: true });
    expect(await p!.potwierdzenieKlienta.findFirstOrThrow({ where: { zapytanieId: z2.id } })).toMatchObject({ rodzaj: "stracony", podejrzenieObejscia: true, spor: false });
    const [w] = await pb.wskaznikiZBazy(godz(new Date(), -1), a);
    expect(w).toMatchObject({ spory: 1, podejrzeniaObejscia: 1, spotkaniaZOdpowiedzia: 1, spotkaniaPotwierdzone: 0, odsetekPotwierdzonychSpotkan: 0 });

    // Wygasły link: odpowiedź odrzucona.
    const { z: z3, zal: zal3 } = await noweZapytanie(b, new Date());
    await rozmowa(b, z3.numer, new Date(), 40);
    wyslane.length = 0;
    expect(await pb.oznaczSpotkanie({ instalatorId: b, numer: z3.numer, termin: godz(new Date(), 24), kto: "b@test", zal: zal3 })).toEqual({ ok: true });
    const t3 = wyslane.find((x) => x.szablon === "potwierdzenie_spotkania")!.tekst.match(/\/potwierdz\/([A-Za-z0-9_-]+)/)![1];
    expect(await pk.odpowiedzNaPotwierdzenie(t3, "tak_termin", godz(new Date(), 24 * 8))).toMatchObject({ ok: false, blad: expect.stringMatching(/wygasł/) });
    expect(await pk.odpowiedzNaPotwierdzenie(t3, "tak_termin")).toEqual({ ok: true });
  });

  it("RODO: usunięcie danych klienta usuwa nagrania (w bazie i u operatora) i opis wyniku", async () => {
    baza.ustawPomostoweTestowo(U);
    const a = await firma({ kolejnosc: 71 });
    const { z, zal, telefon } = await noweZapytanie(a, new Date());
    const pol = await rozmowa(a, z.numer, new Date(), 50, "https://operator.example/nagrania/rodo.mp3");
    await pb.oznaczStracony({ instalatorId: a, numer: z.numer, powod: "inne", opis: "Klient prosi o kontakt dopiero wiosną, numer 600...", kto: "a@test", zal });
    const usun = vi.spyOn(atrapaOperatora, "usunNagranie");
    await anonimizujOsobe(telefon, "nadzor@test", "art. 17 – test");
    expect(await p!.polaczenieTelefoniczne.findUniqueOrThrow({ where: { id: pol.id } })).toMatchObject({ nagranieUrl: null, nagranieUsunieto: expect.any(Date) });
    expect(usun).toHaveBeenCalledWith("https://operator.example/nagrania/rodo.mp3");
    expect((await p!.wynikKontaktu.findFirstOrThrow({ where: { zapytanieId: z.id } })).opis).toBeNull();
    usun.mockRestore();
  });

  it("bez numeru Piecomatu (poza demo) „zadzwoń” jest nieaktywne", async () => {
    baza.ustawPomostoweTestowo(U);
    const a = await firma({ kolejnosc: 81 });
    const { z } = await noweZapytanie(a, new Date());
    vi.stubEnv("NUMER_PIECOMATU", "");
    vi.stubEnv("DEMO_MODE", "");
    try {
      expect(await baza.zadzwon(p!, { instalatorId: a, numer: z.numer, kto: "a@test", operator: atrapaOperatora })).toEqual({ ok: false, blad: baza.BRAK_NUMERU_PIECOMATU });
    } finally {
      vi.stubEnv("NUMER_PIECOMATU", "123456789");
    }
  });
});
