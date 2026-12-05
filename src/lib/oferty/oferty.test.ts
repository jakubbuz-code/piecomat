import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { polaczTestowo, zachowajKonfiguracje } from "@/lib/testy/baza";
import { KLUCZ_OFERT } from "@/lib/moduly/flagi";
import { ofertaPasuje, ofertyDlaWyniku, trescZgodyOferty } from "./reguly";
import { atrapaWebhookaPartnera, trescDlaPartnera } from "./kanaly";
import { sprawdzAdresKanalu, ofertaZFormularza } from "./walidacja";
import { LIMIT_OFERT_Z_IP, zglosOferte, type ZaleznosciOfert } from "./baza";

const r = (z: Partial<Parameters<typeof ofertaPasuje>[0]> = {}) => ({ aktywna: true, pokazPrzyKategoriach: [] as string[], pokazGdyBrakOcieplenia: false, ...z });

describe("oferty dodatkowe – reguły wyświetlania", () => {
  it("nieaktywna nigdy; pompa → fotowoltaika; pellet → dostawy pelletu; brak ocieplenia → termomodernizacja", () => {
    expect(ofertaPasuje(r({ aktywna: false }), { kategoria: "x", ocieplenie: null })).toBe(false);
    expect(ofertaPasuje(r({ pokazPrzyKategoriach: ["pompa-ciepla-powietrze-woda"] }), { kategoria: "pompa-ciepla-powietrze-woda", ocieplenie: "dobre" })).toBe(true);
    expect(ofertaPasuje(r({ pokazPrzyKategoriach: ["kociol-pellet"] }), { kategoria: "pompa-ciepla-powietrze-woda", ocieplenie: "dobre" })).toBe(false);
    expect(ofertaPasuje(r({ pokazGdyBrakOcieplenia: true }), { kategoria: "kociol-pellet", ocieplenie: "brak" })).toBe(true);
    expect(ofertaPasuje(r({ pokazGdyBrakOcieplenia: true }), { kategoria: "kociol-pellet", ocieplenie: "dobre" })).toBe(false);
    expect(ofertaPasuje(r(), { kategoria: null, ocieplenie: null })).toBe(true);
  });
  it("kolejność według pola kolejnosc", () => {
    expect(ofertyDlaWyniku([{ ...r(), kolejnosc: 2, n: "b" }, { ...r(), kolejnosc: 1, n: "a" }], { kategoria: null, ocieplenie: null }).map((o) => o.n)).toEqual(["a", "b"]);
  });
  it("treść zgody wymienia partnera i ofertę", () => {
    expect(trescZgodyOferty("Partner X", "Fotowoltaika")).toMatch(/Partner X.*Fotowoltaika/);
  });
});

describe("oferty dodatkowe – kanały i walidacja", () => {
  const d = { wersja: 1 as const, oferta: "Okna", klient: { imie: "Jan", telefon: "600700800", email: null, kodPocztowy: "00-001" }, kontekst: { kategoriaDoboru: null, wojewodztwo: null }, zgoda: { wersja: 1, kiedy: "2026-12-07T10:00:00Z" } };
  it("webhook partnera to atrapa – nic nie wysyła", async () => {
    expect((await atrapaWebhookaPartnera.przekaz(d, { adres: "https://partner.example/hook", sekret: "s".repeat(20) })).status).toBe("ATRAPA");
  });
  it("e-mail do partnera zawiera tylko dane objęte zgodą", () => {
    const t = trescDlaPartnera(d);
    expect(t.tekst).toContain("+48600700800");
    expect(t.tekst).not.toMatch(/metraż|dom|ip/i);
  });
  it("adres partnera: e-mail albo https; aktywna oferta wymaga partnera i adresu", () => {
    expect(sprawdzAdresKanalu("email", "zly")).not.toBeNull();
    expect(sprawdzAdresKanalu("webhook", "http://partner.example")).not.toBeNull();
    expect(sprawdzAdresKanalu("webhook", "https://partner.example/x")).toBeNull();
    const f = new FormData();
    for (const [k, v] of Object.entries({ slug: "okna", nazwa: "Okna", opis: "", partner: "", kanal: "email", adres: "", kolejnosc: "0", aktywna: "on" })) f.append(k, v);
    expect(ofertaZFormularza(f).success).toBe(false);
  });
});

const p = await polaczTestowo();
const kategorieTestowe: string[] = [];
let przywroc: (() => Promise<void>) | null = null;
const wyslane: string[] = [];
const zal: ZaleznosciOfert = { webhook: atrapaWebhookaPartnera, email: async (w) => { wyslane.push(w.do); return { ok: true, odpowiedz: "atrapa" }; } };

async function oferta(z: Record<string, unknown> = {}) {
  const k = await p!.kategoriaOferty.create({ data: { slug: `test-${randomUUID().slice(0, 12)}`, nazwa: "Oferta testowa", partner: "Partner testowy", kanal: "email", adres: "partner@example.com", aktywna: true, ...z } });
  kategorieTestowe.push(k.id);
  return k;
}
const zgl = (slug: string, ip: string | null = `10.9.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`) =>
  zglosOferte(p!, { slug, imie: "Jan", telefon: "600700800", email: null, kodPocztowy: "00-001", kontekst: { kategoriaDoboru: "kociol-pellet", wojewodztwo: null }, ip }, zal);

beforeAll(async () => { if (p) przywroc = await zachowajKonfiguracje(p, KLUCZ_OFERT); });
afterAll(async () => {
  if (!p) return;
  const z = await p.zgloszenieOferty.findMany({ where: { kategoriaId: { in: kategorieTestowe } }, select: { id: true } });
  await p.logAudytu.deleteMany({ where: { obiektId: { in: z.map((x) => x.id) } } });
  await p.zgloszenieOferty.deleteMany({ where: { kategoriaId: { in: kategorieTestowe } } });
  await p.kategoriaOferty.deleteMany({ where: { id: { in: kategorieTestowe } } });
  await przywroc?.();
  await p.$disconnect();
});

describe.skipIf(!p)("oferty dodatkowe – baza", () => {
  const modul = (wlaczony: boolean) => p!.konfiguracja.upsert({ where: { klucz: KLUCZ_OFERT }, update: { wartosc: { wlaczony } }, create: { klucz: KLUCZ_OFERT, wartosc: { wlaczony } } });

  it("moduł wyłączony albo oferta nieaktywna – odmowa, nic nie zapisane", async () => {
    const k = await oferta();
    await modul(false);
    expect(await zgl(k.slug)).toEqual({ ok: false, blad: "Oferty dodatkowe są wyłączone." });
    await modul(true);
    const n = await oferta({ aktywna: false });
    expect(await zgl(n.slug)).toEqual({ ok: false, blad: "Ta oferta jest niedostępna." });
    expect(await p!.zgloszenieOferty.count({ where: { kategoriaId: { in: [k.id, n.id] } } })).toBe(0);
  });

  it("zgłoszenie zapisuje zgodę (wersja, IP, formularz) i przekazuje e-mailem do partnera", async () => {
    await modul(true);
    const k = await oferta();
    const w = await zgl(k.slug, "10.1.2.3");
    expect(w).toMatchObject({ ok: true, status: "ATRAPA" });
    const z = await p!.zgloszenieOferty.findUniqueOrThrow({ where: { id: (w as { id: string }).id }, include: { zgody: true } });
    expect(z.zgody).toHaveLength(1);
    expect(z.zgody[0]).toMatchObject({ rodzaj: `przekazanie_partnerowi_ofert:${k.slug}`, udzielona: true, wersjaTresci: 1, ip: "10.1.2.3", formularz: "oferta_dodatkowa" });
    expect(wyslane).toContain("partner@example.com");
  });

  it("webhook partnera – atrapa; limit zgłoszeń z jednego IP", async () => {
    await modul(true);
    const k = await oferta({ kanal: "webhook", adres: "https://partner.example/hook" });
    const ip = `10.7.${Math.floor(Math.random() * 250)}.1`;
    for (let i = 0; i < LIMIT_OFERT_Z_IP; i++) expect(await zgl(k.slug, ip)).toMatchObject({ ok: true, status: "ATRAPA" });
    expect(await zgl(k.slug, ip)).toMatchObject({ ok: false, blad: expect.stringMatching(/Za dużo/) });
  });
});
