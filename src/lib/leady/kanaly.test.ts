import { describe, expect, it } from "vitest";
import { createServer } from "node:http";
import { kanalWebhook } from "@/lib/leady/kanaly";
import type { LeadV1 } from "@/lib/leady/typy";

const lead: LeadV1 = {
  wersja: 1, numer: "PCM-TEST-00000", utworzono: "2026-12-05T10:00:00Z", klient: { imie: "Test", telefon: "+48000000000", email: null },
  lokalizacja: { kodPocztowy: "00-000", wojewodztwo: null, powiat: null, gmina: null }, dom: {}, wynikDoboru: null, zestaw: null, bom: null,
  wycena: null, termin: null, zgody: [], zrodlo: {},
};

function serwer(obsluga: (url: string) => { status: number; location?: string }) {
  const trafienia: string[] = [];
  return new Promise<{ url: string; trafienia: string[]; zamknij: () => void }>((ok) => {
    const s = createServer((req, res) => {
      trafienia.push(req.url ?? "");
      const o = obsluga(req.url ?? "");
      if (o.location) res.setHeader("location", o.location);
      res.statusCode = o.status;
      res.end();
    }).listen(0, () => ok({ url: `http://127.0.0.1:${(s.address() as { port: number }).port}`, trafienia, zamknij: () => s.close() }));
  });
}

describe("webhook – ochrona SSRF", () => {
  it("nie podąża za przekierowaniem", async () => {
    const s = await serwer((u) => (u === "/start" ? { status: 302, location: "/wewnetrzny" } : { status: 200 }));
    const w = await kanalWebhook({ url: `${s.url}/start`, sekret: "x" }).wyslij(lead, { kluczIdempotencji: "k", cel: null });
    s.zamknij();
    expect(w.ok).toBe(false);
    expect(w.odpowiedz).toContain("302");
    expect(s.trafienia).toEqual(["/start"]);
  });
  it("ponowna kontrola adresu przed wysyłką blokuje żądanie", async () => {
    const s = await serwer(() => ({ status: 200 }));
    const w = await kanalWebhook({ url: s.url, sekret: "x", sprawdzUrl: async () => "Adres wskazuje na sieć prywatną – niedozwolone." }).wyslij(lead, { kluczIdempotencji: "k", cel: null });
    s.zamknij();
    expect(w.ok).toBe(false);
    expect(s.trafienia).toEqual([]);
  });
});
