import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/system/serwer", () => ({
  zdrowie: async () => ({ kod: 200, tresc: { ok: true, stan: "ok", baza: "ok", kolejka: { zalegle: 0, najstarszaMin: null }, wersja: "abc1234", czasPracySek: 5, czas: "2026-12-06T10:00:00.000Z" } }),
}));

const SEKRET = "sekret-crona-testowy-0123456789";

describe("/api/zdrowie", () => {
  it("publicznie tylko ok i stan", async () => {
    vi.stubEnv("CRON_SECRET", SEKRET);
    const { GET } = await import("./route");
    const r = await GET(new Request("http://x/api/zdrowie"));
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: true, stan: "ok" });
    const zlySekret = await GET(new Request("http://x/api/zdrowie", { headers: { authorization: "Bearer zly-sekret-0123456789abcdef" } }));
    expect(Object.keys(await zlySekret.json())).toEqual(["ok", "stan"]);
  });
  it("szczegóły tylko z nagłówkiem CRON_SECRET", async () => {
    vi.stubEnv("CRON_SECRET", SEKRET);
    const { GET } = await import("./route");
    const r = await GET(new Request("http://x/api/zdrowie", { headers: { authorization: `Bearer ${SEKRET}` } }));
    expect(await r.json()).toMatchObject({ ok: true, stan: "ok", wersja: "abc1234", kolejka: { zalegle: 0 } });
  });
});
