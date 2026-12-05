import { describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ create: vi.fn(async () => ({ id: "e1" })) }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ db: () => ({ wiadomoscEmail: { create: m.create } }) }));
const { wyslijEmail } = await import("@/lib/email/serwer");
const { linkAktywacyjny } = await import("@/lib/email/szablony");

describe("skrzynka nadawcza (atrapa)", () => {
  it("prawdziwy link idzie tylko do dostawcy, w bazie zapisujemy treść z zamaskowanym tokenem", async () => {
    const jawny = "T".repeat(43);
    const wyslane: string[] = [];
    const dostawca = { nazwa: "test", wyslij: async (w: { tekst: string }) => { wyslane.push(w.tekst); return { ok: true, status: "WYSLANO" as const, odpowiedz: "ok" }; } };
    await wyslijEmail({ ...linkAktywacyjny({ firma: "Instal", link: `https://p.pl/konto/aktywuj/${jawny}`, waznyGodz: 72 }), do: "jan@firma.pl" }, dostawca);
    expect(wyslane[0]).toContain(jawny);
    const zapisane = (m.create.mock.calls[0] as unknown as [{ data: { tresc: string } }])[0].data.tresc;
    expect(zapisane).not.toContain(jawny);
    expect(zapisane).toContain("/konto/aktywuj/[ukryto]");
  });
});
