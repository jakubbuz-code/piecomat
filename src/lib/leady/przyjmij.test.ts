import { describe, expect, it, beforeEach } from "vitest";
import { createServer, type Server } from "node:http";
import { dostarczZapytanie, przyjmijZapytanie, przetworzKolejke, type Zaleznosci } from "@/lib/leady/przyjmij";
import { magazynWPamieci } from "@/lib/leady/magazynPamiec";
import { kanalCrmMock, kanalEmailMock, kanalWebhook, odebraneCrmMock, wyslaneEmaileMock } from "@/lib/leady/kanaly";
import { sprawdzPodpis } from "@/lib/leady/podpis";
import type { NoweZapytanie } from "@/lib/leady/typy";

const SEKRET = "sekret-testowy-instalatora";

const dane = (nadpisz: Partial<NoweZapytanie> = {}): NoweZapytanie => ({
  imie: "Anna", telefon: "+48 600 100 200", email: null, kodPocztowy: "32-020", wojewodztwo: "małopolskie", powiat: "wielicki", gmina: "Wieliczka",
  kategoria: "kociol-pellet", produktSlug: "demotherm-pellet-16", wersja: "srednia", termin: "do_3_miesiecy",
  daneDomu: { metraz: 140 }, wynikDoboru: { mocKw: 12.6 }, bom: [], wycena: { sumaBrutto: null, cennik: null }, zrodlo: { utm_source: "google" },
  zgody: [{ rodzaj: "kontakt_telefoniczny", udzielona: true, wersjaTresci: 1 }], ip: "127.0.0.1", ...nadpisz,
});

function serwer(odpowiedz: (n: number) => number): Promise<{ url: string; odebrane: { body: string; podpis: string; klucz: string }[]; zamknij: () => void }> {
  const odebrane: { body: string; podpis: string; klucz: string }[] = [];
  return new Promise((ok) => {
    const s: Server = createServer((req, res) => {
      let body = "";
      req.on("data", (c) => (body += c));
      req.on("end", () => {
        odebrane.push({ body, podpis: String(req.headers["x-piecomat-signature"]), klucz: String(req.headers["x-piecomat-idempotency-key"]) });
        res.statusCode = odpowiedz(odebrane.length);
        res.end();
      });
    }).listen(0, () => {
      const port = (s.address() as { port: number }).port;
      ok({ url: `http://127.0.0.1:${port}/lead`, odebrane, zamknij: () => s.close() });
    });
  });
}

function zaleznosci(url: string, opcje: { awariaCrm?: boolean } = {}): Zaleznosci & { magazyn: ReturnType<typeof magazynWPamieci> } {
  const magazyn = magazynWPamieci();
  const webhook = kanalWebhook({ url, sekret: SEKRET });
  const crm = kanalCrmMock({ awaria: opcje.awariaCrm });
  return {
    magazyn,
    przydziel: (woj, powiat) => (woj === "małopolskie" ? (powiat === "nowotarski" ? "i2" : "i1") : null),
    kanalyDla: (inst) => [{ kanal: crm, cel: "piecomat" }, ...(inst ? [{ kanal: webhook, cel: inst }] : [{ kanal: kanalEmailMock("nadzor@piecomat.pl", "Do ręcznego przydziału"), cel: "nadzor" }])],
    kanalPoKanale: (n) => (n === "webhook" ? webhook : n === "crm:mock" ? crm : null),
    mailAwaryjny: kanalEmailMock("awaria@piecomat.pl", "AWARIA dostarczenia"),
  };
}

describe("przyjmowanie i dostarczanie zapytań", () => {
  beforeEach(() => { odebraneCrmMock.length = 0; wyslaneEmaileMock.length = 0; });

  it("zapytanie trafia do webhooka instalatora i do CRM w < 5 s, z poprawnym podpisem", async () => {
    const s = await serwer(() => 200);
    const zal = zaleznosci(s.url);
    const start = performance.now();
    const w = await przyjmijZapytanie(dane(), zal);
    const czas = performance.now() - start;
    s.zamknij();
    expect(w.rodzaj).toBe("przyjete");
    if (w.rodzaj !== "przyjete") return;
    expect(czas).toBeLessThan(5000);
    expect(w.zapytanie.instalatorId).toBe("i1");
    expect(w.dostarczenia.every((d) => d.status === "DOSTARCZONE")).toBe(true);
    expect(odebraneCrmMock).toHaveLength(1);
    expect(s.odebrane).toHaveLength(1);
    expect(sprawdzPodpis(SEKRET, s.odebrane[0].body, s.odebrane[0].podpis)).toBe(true);
    expect(sprawdzPodpis("zly-sekret", s.odebrane[0].body, s.odebrane[0].podpis)).toBe(false);
    expect(JSON.parse(s.odebrane[0].body)).toMatchObject({ wersja: 1, numer: w.zapytanie.numer, klient: { telefon: "+48600100200" } });
  });

  it("powiat nadpisuje województwo, a brak przypisania trafia do kolejki ręcznej z powiadomieniem nadzoru", async () => {
    const s = await serwer(() => 200);
    const zal = zaleznosci(s.url);
    const a = await przyjmijZapytanie(dane({ powiat: "nowotarski", telefon: "600000001" }), zal);
    const b = await przyjmijZapytanie(dane({ wojewodztwo: "podlaskie", powiat: "Białystok", telefon: "600000002" }), zal);
    s.zamknij();
    expect(a.rodzaj === "przyjete" && a.zapytanie.instalatorId).toBe("i2");
    expect(b.rodzaj === "przyjete" && b.zapytanie.status).toBe("DO_RECZNEGO_PRZYDZIALU");
    expect(wyslaneEmaileMock.some((m) => m.do === "nadzor@piecomat.pl")).toBe(true);
  });

  it("deduplikacja po telefonie w oknie czasowym", async () => {
    const s = await serwer(() => 200);
    const zal = zaleznosci(s.url);
    const a = await przyjmijZapytanie(dane(), zal);
    const b = await przyjmijZapytanie(dane({ telefon: "600-100-200" }), zal);
    s.zamknij();
    expect(b).toEqual({ rodzaj: "duplikat", numer: a.rodzaj === "przyjete" ? a.zapytanie.numer : "" });
    expect(zal.magazyn.zapytania).toHaveLength(1);
  });

  it("awaria webhooka → kolejka z ponawianiem, ten sam klucz idempotencji, po wyczerpaniu prób mail awaryjny", async () => {
    const s = await serwer(() => 500);
    let teraz = new Date("2026-12-05T10:00:00Z");
    const zal = { ...zaleznosci(s.url), teraz: () => teraz };
    const w = await przyjmijZapytanie(dane(), zal);
    expect(w.rodzaj).toBe("przyjete");
    const webhook = zal.magazyn.dostarczenia.find((d) => d.kanal === "webhook")!;
    expect(webhook.status).toBe("PONAWIANE");
    expect(webhook.nastepnaProba).not.toBeNull();

    expect(await przetworzKolejke(zal)).toHaveLength(0); // jeszcze nie pora
    teraz = new Date(teraz.getTime() + 61_000);
    await przetworzKolejke(zal);
    expect(webhook.proby).toBe(2);
    teraz = new Date(teraz.getTime() + 301_000);
    await przetworzKolejke(zal);
    s.zamknij();
    expect(webhook.status).toBe("MAIL_AWARYJNY");
    expect(wyslaneEmaileMock.some((m) => m.do === "awaria@piecomat.pl")).toBe(true);
    expect(new Set(s.odebrane.map((o) => o.klucz)).size).toBe(1);
    expect(s.odebrane).toHaveLength(3);
  });

  it("awaria CRM nie blokuje dostarczenia do instalatora", async () => {
    const s = await serwer(() => 200);
    const zal = zaleznosci(s.url, { awariaCrm: true });
    const w = await przyjmijZapytanie(dane(), zal);
    s.zamknij();
    if (w.rodzaj !== "przyjete") throw new Error();
    expect(w.dostarczenia.find((d) => d.kanal === "webhook")?.status).toBe("DOSTARCZONE");
    expect(w.dostarczenia.find((d) => d.kanal === "crm:mock")?.status).toBe("PONAWIANE");
  });

  it("podwyższone ryzyko: zapis bez wysyłki, wysyłka dopiero po potwierdzeniu SMS", async () => {
    const s = await serwer(() => 200);
    const zal = zaleznosci(s.url);
    const w = await przyjmijZapytanie(dane(), zal, { wstrzymajDoSms: true });
    expect(w.rodzaj).toBe("oczekuje_na_sms");
    expect(zal.magazyn.dostarczenia).toHaveLength(0);
    expect(s.odebrane).toHaveLength(0);
    if (w.rodzaj !== "oczekuje_na_sms") return;
    const d = await dostarczZapytanie(w.zapytanie, zal);
    s.zamknij();
    expect(d.every((x) => x.status === "DOSTARCZONE")).toBe(true);
    expect(zal.magazyn.zapytania[0].status).toBe("PRZYDZIELONE");
    expect(s.odebrane).toHaveLength(1);
  });
});

describe("przekazanie do kolejnego instalatora (15a)", () => {
  it("start odliczania po przydziale i wysyłka bez CRM przy przekazaniu", async () => {
    const s = await serwer(() => 200);
    try {
      const zal = zaleznosci(s.url);
      const starty: string[] = [];
      zal.poPrzydziale = async (_, inst) => { starty.push(inst); };
      const w = await przyjmijZapytanie(dane({ telefon: "600 900 901" }), zal);
      if (w.rodzaj !== "przyjete") throw new Error(w.rodzaj);
      expect(starty).toEqual(["i1"]);
      const przekazane = { ...w.zapytanie, instalatorId: "i3" };
      const d = await dostarczZapytanie(przekazane, zal, { bezCrm: true });
      expect(d.map((x) => x.cel)).toEqual(["i3"]);
      expect(starty).toEqual(["i1", "i3"]);
    } finally { s.zamknij(); }
  });
});
