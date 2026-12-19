import { beforeEach, describe, expect, it } from "vitest";
import { LIMITY, OKNO_MS, wLimicie, wyczyscLimity, zNaszejStrony } from "./limit";

const naglowki = (h: Record<string, string>) => new Headers(h);

describe("liczniki reklam – ochrona przed nabijaniem", () => {
  beforeEach(() => wyczyscLimity());

  it("zliczamy tylko żądania z naszej strony; brak nagłówka = odrzucenie", () => {
    expect(zNaszejStrony(naglowki({ "sec-fetch-site": "same-origin" }))).toBe(true);
    expect(zNaszejStrony(naglowki({ "sec-fetch-site": "cross-site" }))).toBe(false);
    expect(zNaszejStrony(naglowki({ "sec-fetch-site": "same-site" }))).toBe(false);
    expect(zNaszejStrony(naglowki({}))).toBe(false);
  });

  it("limit na IP i kampanię w oknie godzinowym", () => {
    const t = 1_000_000;
    const n = LIMITY.klikniecie.naIp;
    for (let i = 0; i < n; i++) expect(wLimicie("1.2.3.4", "kamp-a", "klikniecie", t)).toBe(true);
    expect(wLimicie("1.2.3.4", "kamp-a", "klikniecie", t)).toBe(false);
    // Inna kampania, inne IP i inny rodzaj zdarzenia – osobne liczniki.
    expect(wLimicie("1.2.3.4", "kamp-b", "klikniecie", t)).toBe(true);
    expect(wLimicie("5.6.7.8", "kamp-a", "klikniecie", t)).toBe(true);
    expect(wLimicie("1.2.3.4", "kamp-a", "wyswietlenie", t)).toBe(true);
    // Po upływie okna licznik startuje od nowa.
    expect(wLimicie("1.2.3.4", "kamp-a", "klikniecie", t + OKNO_MS)).toBe(true);
  });

  it("żądania bez IP dzielą wspólny limit globalny", () => {
    const t = 5_000_000;
    for (let i = 0; i < LIMITY.klikniecie.globalnyBezIp; i++) wLimicie(null, "kamp-c", "klikniecie", t);
    expect(wLimicie(null, "kamp-c", "klikniecie", t)).toBe(false);
  });
});
