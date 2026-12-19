/**
 * Centralka (15j) na prawdziwej bazie: „zadzwoń”, uprawnienia, pierwszy kontakt, webhook statusu (podpis, walidacja, idempotencja).
 * Uruchamiane z DATABASE_URL (vitest.config.mts). Każdy test sprząta po sobie; ustawienia centralki przywracane po testach.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { polaczTestowo, zachowajKonfiguracje } from "@/lib/testy/baza";
import { zaszyfruj } from "@/lib/sekrety";
import { numerPosredniczacy, obsluzZdarzenie, ustawPomostoweTestowo, zadzwon } from "./baza";
import { domyslnePomostowe } from "./pomostowe";
import { atrapaOperatora, NAGLOWEK_PODPISU, podpiszWebhookAtrapy } from "./operator";
import { KLUCZ_CENTRALKI, type UstawieniaCentralki } from "./ustawienia";

vi.mock("server-only", () => ({}));
// zmienStatus (lib/zapytania/obsluga) korzysta z db() – w teście ten sam klient co reszta testu.
vi.mock("@/lib/db", () => ({ db: () => p, bazaDostepna: () => true }));

const p = await polaczTestowo();
const firmy: string[] = [];
const zapytania: string[] = [];
let przywroc: (() => Promise<void>) | null = null;
const SEKRET = "sekret-testowy-centralki-1234567890";

async function ustaw(u: Partial<UstawieniaCentralki>) {
  const w = { wlaczony: true, nagrywanie: false, komunikatNagrywania: "", sekretWebhooka: zaszyfruj(SEKRET), ...u };
  await p!.konfiguracja.upsert({ where: { klucz: KLUCZ_CENTRALKI }, update: { wartosc: w }, create: { klucz: KLUCZ_CENTRALKI, wartosc: w } });
}

async function firma(telefon: string | null = "500100200") {
  const id = `test-centralka-${randomUUID()}`;
  await p!.instalator.create({ data: { id, nazwa: "Firma testowa centralki", nip: `C${randomUUID().slice(0, 12)}`, aktywny: true, telefon } });
  firmy.push(id);
  return id;
}

async function zapytanie(instalatorId: string, status: "PRZYDZIELONE" | "PRZYJETE" | "WYGRANA" | "PRZEGRANA" = "PRZYJETE", zanonimizowano: Date | null = null) {
  const z = await p!.zapytanie.create({
    data: { numer: `TEST-C-${randomUUID().slice(0, 8)}`, imie: "Test", telefon: "600700800", kodPocztowy: "00-001", daneDomu: {}, instalatorId, status, zanonimizowano, przyjeto: status === "PRZYDZIELONE" ? null : new Date(Date.now() - 600_000) },
  });
  zapytania.push(z.id);
  return z;
}

// Testy dotychczasowej centralki – połączenia pomostowe wyłączone niezależnie od wpisu w bazie.
ustawPomostoweTestowo({ ...domyslnePomostowe, wlaczony: false });
beforeAll(async () => { if (p) przywroc = await zachowajKonfiguracje(p, KLUCZ_CENTRALKI); });
afterAll(async () => {
  if (!p) return;
  await p.polaczenieTelefoniczne.deleteMany({ where: { zapytanieId: { in: zapytania } } });
  await p.numerPosredniczacy.deleteMany({ where: { zapytanieId: { in: zapytania } } });
  await p.logAudytu.deleteMany({ where: { obiektId: { in: zapytania } } });
  await p.zapytanie.deleteMany({ where: { id: { in: zapytania } } });
  await p.instalator.deleteMany({ where: { id: { in: firmy } } });
  await przywroc?.();
  await p.$disconnect();
});

describe.skipIf(!p)("centralka – baza", () => {
  it("wyłączony moduł: „zadzwoń” odmawia", async () => {
    await ustaw({ wlaczony: false });
    const f = await firma();
    const z = await zapytanie(f);
    expect(await zadzwon(p!, { instalatorId: f, numer: z.numer, kto: "test", operator: atrapaOperatora })).toEqual({ ok: false, blad: "Centralka jest wyłączona przez nadzór." });
  });

  it("uprawnienia: cudze zapytanie = nie znaleziono; przed przyjęciem – odmowa; bez telefonu firmy – odmowa", async () => {
    await ustaw({});
    const f = await firma(), inna = await firma(), bezTel = await firma(null);
    const z = await zapytanie(f);
    expect(await zadzwon(p!, { instalatorId: inna, numer: z.numer, kto: "test", operator: atrapaOperatora })).toMatchObject({ ok: false, blad: "Nie znaleziono zapytania." });
    const nowe = await zapytanie(f, "PRZYDZIELONE");
    expect(await zadzwon(p!, { instalatorId: f, numer: nowe.numer, kto: "test", operator: atrapaOperatora })).toMatchObject({ ok: false, blad: expect.stringMatching(/po przyjęciu/) });
    const z2 = await zapytanie(bezTel);
    expect(await zadzwon(p!, { instalatorId: bezTel, numer: z2.numer, kto: "test", operator: atrapaOperatora })).toMatchObject({ ok: false, blad: expect.stringMatching(/telefonu firmy/) });
  });

  it("pierwszy kontakt = pierwsze odebrane połączenie z panelu; odebrane zmienia status na KONTAKT; drugie kliknięcie w trakcie – odmowa", async () => {
    await ustaw({});
    const f = await firma();
    const z = await zapytanie(f);
    const w = await zadzwon(p!, { instalatorId: f, numer: z.numer, kto: "instalator@test", operator: atrapaOperatora });
    expect(w).toMatchObject({ ok: true, nagrywane: false });
    // Samo zlecenie połączenia to jeszcze nie kontakt z klientem.
    expect((await p!.zapytanie.findUniqueOrThrow({ where: { id: z.id } })).pierwszyKontakt).toBeNull();
    expect(await zadzwon(p!, { instalatorId: f, numer: z.numer, kto: "test", operator: atrapaOperatora })).toMatchObject({ ok: false, blad: expect.stringMatching(/w toku/) });

    const pol = await p!.polaczenieTelefoniczne.findFirstOrThrow({ where: { zapytanieId: z.id } });
    expect(pol).toMatchObject({ kto: "instalator@test", demo: true, status: "ZAINICJOWANE" });
    const odebrano = new Date();
    await obsluzZdarzenie(p!, { idPolaczenia: pol.zewnetrzneId, status: "ODEBRANE", kiedy: odebrano }, atrapaOperatora);
    const po = await p!.zapytanie.findUniqueOrThrow({ where: { id: z.id } });
    expect(po.status).toBe("KONTAKT");
    expect(po.pierwszyKontakt).toEqual(odebrano);
    const kon = await obsluzZdarzenie(p!, { idPolaczenia: pol.zewnetrzneId, status: "ZAKONCZONE", kiedy: new Date(), czasSekund: 95 }, atrapaOperatora);
    expect(kon).toMatchObject({ ok: true, zmiana: true });
    expect(await obsluzZdarzenie(p!, { idPolaczenia: pol.zewnetrzneId, status: "ZAKONCZONE", kiedy: new Date(), czasSekund: 95 }, atrapaOperatora)).toMatchObject({ ok: true, zmiana: false });
    expect(await p!.polaczenieTelefoniczne.findUniqueOrThrow({ where: { id: pol.id } })).toMatchObject({ status: "ZAKONCZONE", odebrane: true, czasSekund: 95 });
    // Pierwszy kontakt nie zmienia się przy kolejnych połączeniach.
    const drugie = await zadzwon(p!, { instalatorId: f, numer: z.numer, kto: "test", operator: atrapaOperatora });
    expect(drugie.ok).toBe(true);
    expect((await p!.zapytanie.findUniqueOrThrow({ where: { id: z.id } })).pierwszyKontakt).toEqual(po.pierwszyKontakt);
  });

  it("nagrywanie tylko z włączonym przełącznikiem i komunikatem", async () => {
    await ustaw({ nagrywanie: true, komunikatNagrywania: "Rozmowa jest nagrywana w celu obsługi zapytania." });
    const f = await firma();
    const z = await zapytanie(f);
    expect(await zadzwon(p!, { instalatorId: f, numer: z.numer, kto: "test", operator: atrapaOperatora })).toMatchObject({ ok: true, nagrywane: true });
  });

  it("numer pośredniczący: stały dla zapytania; połączenie przychodzące tworzy wpis przy zapytaniu", async () => {
    await ustaw({});
    const f = await firma();
    const z = await zapytanie(f);
    const a = await numerPosredniczacy(p!, { instalatorId: f, numer: z.numer, kto: "test", operator: atrapaOperatora });
    const b = await numerPosredniczacy(p!, { instalatorId: f, numer: z.numer, kto: "test", operator: atrapaOperatora });
    expect(a.ok && b.ok && a.numer === b.numer).toBe(true);
    const numer = (a as { numer: string }).numer;
    const id = `atrapa-przych-${randomUUID()}`;
    expect(await obsluzZdarzenie(p!, { idPolaczenia: id, status: "DZWONI", kiedy: new Date(), numerPosredniczacy: numer }, atrapaOperatora)).toMatchObject({ ok: true, zmiana: true });
    expect(await p!.polaczenieTelefoniczne.findUniqueOrThrow({ where: { zewnetrzneId: id } })).toMatchObject({ zapytanieId: z.id, instalatorId: f, kierunek: "przez_numer" });
    // Telefon klienta na numer pośredniczący nie jest „pierwszym kontaktem” instalatora (czas reakcji, 15a).
    await obsluzZdarzenie(p!, { idPolaczenia: id, status: "ODEBRANE", kiedy: new Date() }, atrapaOperatora);
    expect((await p!.zapytanie.findUniqueOrThrow({ where: { id: z.id } })).pierwszyKontakt).toBeNull();
    expect(await obsluzZdarzenie(p!, { idPolaczenia: `atrapa-${randomUUID()}`, status: "DZWONI", kiedy: new Date(), numerPosredniczacy: "+48000999999" }, atrapaOperatora)).toMatchObject({ ok: false, kod: 404 });
  });

  it("zamknięte albo zanonimizowane zapytanie: brak „zadzwoń” i numeru pośredniczącego", async () => {
    await ustaw({});
    const f = await firma();
    for (const [status, rodo, blad] of [["WYGRANA", null, "Zapytanie jest zamknięte."], ["PRZEGRANA", null, "Zapytanie jest zamknięte."], ["PRZYJETE", new Date(), "Dane klienta zostały usunięte (RODO)."]] as const) {
      const z = await zapytanie(f, status, rodo);
      expect(await numerPosredniczacy(p!, { instalatorId: f, numer: z.numer, kto: "test", operator: atrapaOperatora })).toEqual({ ok: false, blad });
      expect(await zadzwon(p!, { instalatorId: f, numer: z.numer, kto: "test", operator: atrapaOperatora })).toEqual({ ok: false, blad });
    }
  });

  it("zamknięcie zapytania zwalnia numer pośredniczący; webhook nie zapisuje zdarzeń zamkniętego zapytania", async () => {
    await ustaw({});
    const { zmienStatus } = await import("@/lib/zapytania/obsluga");
    const f = await firma();
    const z = await zapytanie(f);
    await zadzwon(p!, { instalatorId: f, numer: z.numer, kto: "test", operator: atrapaOperatora });
    const pol = await p!.polaczenieTelefoniczne.findFirstOrThrow({ where: { zapytanieId: z.id } });
    const np = await numerPosredniczacy(p!, { instalatorId: f, numer: z.numer, kto: "test", operator: atrapaOperatora });
    expect(np.ok).toBe(true);
    const zwolnij = vi.spyOn(atrapaOperatora, "zwolnijNumer");
    expect(await zmienStatus(f, z.numer, "WYGRANA", "instalator@test")).toMatchObject({ ok: true });
    expect((await p!.numerPosredniczacy.findUniqueOrThrow({ where: { zapytanieId: z.id } })).zwolniono).not.toBeNull();
    expect(zwolnij).toHaveBeenCalledWith((np as { numer: string }).numer);
    zwolnij.mockRestore();
    // Zdarzenie dla trwającego połączenia po zamknięciu: potwierdzone, bez zapisu.
    expect(await obsluzZdarzenie(p!, { idPolaczenia: pol.zewnetrzneId, status: "ODEBRANE", kiedy: new Date() }, atrapaOperatora)).toMatchObject({ ok: true, zmiana: false });
    expect(await p!.polaczenieTelefoniczne.findUniqueOrThrow({ where: { id: pol.id } })).toMatchObject({ status: "ZAINICJOWANE", odebrane: false });
    expect((await p!.zapytanie.findUniqueOrThrow({ where: { id: z.id } })).pierwszyKontakt).toBeNull();
    // Zwolniony numer pośredniczący nie przyjmuje nowych połączeń.
    expect(await obsluzZdarzenie(p!, { idPolaczenia: `atrapa-${randomUUID()}`, status: "DZWONI", kiedy: new Date(), numerPosredniczacy: (np as { numer: string }).numer }, atrapaOperatora)).toMatchObject({ ok: false, kod: 404 });
  });

  it("webhook: podpis, walidacja i zapis statusu", async () => {
    await ustaw({});
    const { POST } = await import("@/app/api/centralka/webhook/route");
    const f = await firma();
    const z = await zapytanie(f);
    await zadzwon(p!, { instalatorId: f, numer: z.numer, kto: "test", operator: atrapaOperatora });
    const pol = await p!.polaczenieTelefoniczne.findFirstOrThrow({ where: { zapytanieId: z.id } });
    const wyslij = (body: string, podpis?: string) => POST(new Request("http://localhost/api/centralka/webhook", { method: "POST", body, headers: { "content-type": "application/json", ...(podpis ? { [NAGLOWEK_PODPISU]: podpis } : {}) } }));
    const body = JSON.stringify({ idPolaczenia: pol.zewnetrzneId, status: "NIEODEBRANE", kiedy: new Date().toISOString() });
    expect((await wyslij(body)).status).toBe(401);
    expect((await wyslij(body, podpiszWebhookAtrapy("zly-sekret-0000000000", body))).status).toBe(401);
    const zle = JSON.stringify({ idPolaczenia: pol.zewnetrzneId, status: "NIEODEBRANE", kiedy: "wczoraj" });
    expect((await wyslij(zle, podpiszWebhookAtrapy(SEKRET, zle))).status).toBe(422);
    expect((await wyslij(body, podpiszWebhookAtrapy(SEKRET, body))).status).toBe(200);
    expect((await p!.polaczenieTelefoniczne.findUniqueOrThrow({ where: { id: pol.id } })).status).toBe("NIEODEBRANE");
    const nieznane = JSON.stringify({ idPolaczenia: "atrapa-nieznane", status: "DZWONI", kiedy: new Date().toISOString() });
    expect((await wyslij(nieznane, podpiszWebhookAtrapy(SEKRET, nieznane))).status).toBe(404);
    await ustaw({ sekretWebhooka: null });
    expect((await wyslij(body, podpiszWebhookAtrapy(SEKRET, body))).status).toBe(503);
  });
});
