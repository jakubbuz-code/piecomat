/**
 * Dwufazowe dostarczanie leada (AUD-006) na prawdziwej bazie: przydział → webhook z podglądem bez kontaktu;
 * przyjęcie w panelu/API (zmienStatus) → webhook z pełnym leadem; API v1 przed przyjęciem zwraca podgląd.
 */
import { randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { polaczTestowo, zachowajKonfiguracje } from "@/lib/testy/baza";
import { zaszyfruj } from "@/lib/sekrety";
import { KLUCZ_PORTFELA } from "@/lib/portfel/ustawienia";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ db: () => p, bazaDostepna: () => true }));

const p = await polaczTestowo();
const { przyjmijZapytanie } = await import("./przyjmij");
const { zaleznosciProdukcyjne } = await import("./serwer");
const { zmienStatus, BRAK_UMOWY } = await import("@/lib/zapytania/obsluga");
// Dotychczasowe zasady (przyjęcie → opłata → kontakt): połączenia pomostowe wyłączone niezależnie od wpisu w bazie.
(await import("@/lib/centralka/baza")).ustawPomostoweTestowo({ ...(await import("@/lib/centralka/pomostowe")).domyslnePomostowe, wlaczony: false });

const odebrane: { body: string; zdarzenie: string }[] = [];
let serwer: Server;
let url = "";
const firmy: string[] = [];
const zapytania: string[] = [];
let przywroc: (() => Promise<void>) | null = null;
const poprzedniPrywatne = process.env.ALLOW_PRIVATE_WEBHOOKS;

beforeAll(async () => {
  if (!p) return;
  process.env.ALLOW_PRIVATE_WEBHOOKS = "true";
  przywroc = await zachowajKonfiguracje(p, KLUCZ_PORTFELA);
  await p.konfiguracja.upsert({ where: { klucz: KLUCZ_PORTFELA }, update: { wartosc: { wlaczony: false } }, create: { klucz: KLUCZ_PORTFELA, wartosc: { wlaczony: false } } });
  await new Promise<void>((ok) => {
    serwer = createServer((req, res) => {
      let body = "";
      req.on("data", (c) => (body += c));
      req.on("end", () => { odebrane.push({ body, zdarzenie: String(req.headers["x-piecomat-event"]) }); res.statusCode = 200; res.end(); });
    }).listen(0, "127.0.0.1", () => { url = `http://127.0.0.1:${(serwer.address() as { port: number }).port}/lead`; ok(); });
  });
});

afterAll(async () => {
  serwer?.close();
  process.env.ALLOW_PRIVATE_WEBHOOKS = poprzedniPrywatne;
  if (!p) return;
  await p.dostarczenie.deleteMany({ where: { zapytanieId: { in: zapytania } } });
  await p.przydzialZapytania.deleteMany({ where: { zapytanieId: { in: zapytania } } });
  await p.zgoda.deleteMany({ where: { zapytanieId: { in: zapytania } } });
  await p.logAudytu.deleteMany({ where: { obiektId: { in: zapytania } } });
  await p.zapytanie.deleteMany({ where: { id: { in: zapytania } } });
  await p.polaczenieCrm.deleteMany({ where: { instalatorId: { in: firmy } } });
  await p.instalator.deleteMany({ where: { id: { in: firmy } } });
  await przywroc?.();
  await p.$disconnect();
});

describe.skipIf(!p)("dwufazowe dostarczanie leada – baza", () => {
  it("kontakt trafia do webhooka instalatora dopiero po przyjęciu", async () => {
    const f = `test-lead-${randomUUID()}`;
    await p!.instalator.create({ data: { id: f, nazwa: "Firma testowa leadów", nip: `L${randomUUID().slice(0, 12)}`, aktywny: true } });
    firmy.push(f);
    await p!.polaczenieCrm.create({ data: { instalatorId: f, rodzaj: "webhook", konfiguracja: { url }, sekret: zaszyfruj("sekret-testowy-leadow-1234567890") } });

    const telefon = `5${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
    const zal = { ...zaleznosciProdukcyjne(), przydziel: () => f };
    const w = await przyjmijZapytanie({
      imie: "Bożena", telefon, email: "bozena@example.com", kodPocztowy: "32-020", wojewodztwo: "małopolskie", powiat: "wielicki", gmina: "Wieliczka",
      kategoria: "kociol-pellet", produktSlug: null, wersja: "srednia", termin: "pilne", daneDomu: { metraz: 120, kodPocztowy: "32-020" }, wynikDoboru: { mocKw: 11 },
      bom: [{ nazwa: "Kocioł testowy", ilosc: 1 }], wycena: { sumaBrutto: 30000, cennik: "test" }, zrodlo: {}, ip: null,
      zgody: [{ rodzaj: "kontakt_telefoniczny", udzielona: true, wersjaTresci: 1 }], typZapytania: "ogledziny", mocKw: 11, wiadomosc: "brama od podwórka",
    }, zal);
    if (w.rodzaj !== "przyjete") throw new Error(w.rodzaj);
    zapytania.push(w.zapytanie.id);

    const doFirmy = () => odebrane.filter((o) => o.body.includes(w.zapytanie.numer));
    expect(doFirmy()).toHaveLength(1);
    const podglad = doFirmy()[0];
    expect(podglad.zdarzenie).toBe("zapytanie.przydzielone");
    for (const k of ["Bożena", telefon, "bozena@example.com", "32-020", "brama od podwórka"]) expect(podglad.body).not.toContain(k);
    expect(JSON.parse(podglad.body)).toMatchObject({ typZapytania: "ogledziny", moc: { kw: 11 }, wycena: { sumaBrutto: 30000 } });

    // Zapis w bazie: migawka i typ (AUD-025).
    const zb = await p!.zapytanie.findUniqueOrThrow({ where: { id: w.zapytanie.id } });
    expect(zb).toMatchObject({ typZapytania: "OGLEDZINY", mocKw: 11, wiadomosc: "brama od podwórka" });
    expect(zb.bom).not.toBeNull();

    expect(await zmienStatus(f, w.zapytanie.numer, "PRZYJETE", "test@piecomat")).toMatchObject({ ok: true });
    expect(doFirmy()).toHaveLength(2);
    expect(doFirmy()[1].zdarzenie).toBe("zapytanie.przyjete");
    expect(JSON.parse(doFirmy()[1].body)).toMatchObject({ klient: { imie: "Bożena", telefon: `+48${telefon}`, email: "bozena@example.com" }, wiadomosc: "brama od podwórka" });
    const d = await p!.dostarczenie.findMany({ where: { zapytanieId: w.zapytanie.id, cel: f }, orderBy: { kiedy: "asc" } });
    expect(d.map((x) => [x.kluczIdempotencji.endsWith(":kontakt"), x.status])).toEqual([[false, "DOSTARCZONE"], [true, "DOSTARCZONE"]]);
  });

  it("płatne przyjęcie bez zaakceptowanej umowy jest blokowane, a kontakt nie wychodzi (AUD-036)", async () => {
    await p!.konfiguracja.update({ where: { klucz: KLUCZ_PORTFELA }, data: { wartosc: { wlaczony: true, cenaZapytaniaGrosze: 100, blokadaUjemnegoSalda: false } } });
    try {
      const f = `test-lead-${randomUUID()}`;
      await p!.instalator.create({ data: { id: f, nazwa: "Firma bez umowy", nip: `L${randomUUID().slice(0, 12)}`, aktywny: true } });
      firmy.push(f);
      await p!.polaczenieCrm.create({ data: { instalatorId: f, rodzaj: "webhook", konfiguracja: { url }, sekret: zaszyfruj("sekret-testowy-leadow-1234567890") } });
      const telefon = `5${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
      const w = await przyjmijZapytanie({
        imie: "Czesław", telefon, email: null, kodPocztowy: "32-020", wojewodztwo: "małopolskie", powiat: "wielicki", gmina: "Wieliczka",
        kategoria: null, produktSlug: null, wersja: null, termin: "nie_wiem", daneDomu: {}, wynikDoboru: null, bom: null, wycena: null, zrodlo: {}, ip: null,
        zgody: [{ rodzaj: "kontakt_telefoniczny", udzielona: true, wersjaTresci: 1 }],
      }, { ...zaleznosciProdukcyjne(), przydziel: () => f });
      if (w.rodzaj !== "przyjete") throw new Error(w.rodzaj);
      zapytania.push(w.zapytanie.id);
      expect(await zmienStatus(f, w.zapytanie.numer, "PRZYJETE", "test@piecomat")).toEqual({ ok: false, blad: BRAK_UMOWY });
      expect((await p!.zapytanie.findUniqueOrThrow({ where: { id: w.zapytanie.id } })).status).toBe("PRZYDZIELONE");
      const doFirmy = odebrane.filter((o) => o.body.includes(w.zapytanie.numer));
      expect(doFirmy.map((o) => o.zdarzenie)).toEqual(["zapytanie.przydzielone"]);
      expect(doFirmy[0].body).not.toContain(telefon);
    } finally {
      await p!.konfiguracja.update({ where: { klucz: KLUCZ_PORTFELA }, data: { wartosc: { wlaczony: false } } });
    }
  });
});