import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ findMany: vi.fn(), update: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ db: () => ({ plik: m }) }));
const { usunPlikiZapytania } = await import("@/lib/pliki/serwer");
const { zapytaniaZPlikamiDoUsuniecia } = await import("@/lib/rodo/serwer");

describe("RODO – usuwanie plików", () => {
  beforeEach(() => vi.clearAllMocks());
  it("błąd usunięcia z dysku nie oznacza pliku jako usuniętego (następna retencja ponowi próbę)", async () => {
    m.findMany.mockResolvedValue([{ id: "p1", klucz: "a".repeat(32) }, { id: "p2", klucz: "b".repeat(32) }]);
    const usun = vi.fn(async (k: string) => { if (k.startsWith("a")) throw new Error("EIO"); });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const w = await usunPlikiZapytania("z1", new Date(), usun);
    expect(w).toEqual({ usuniete: 1, bledy: 1 });
    expect(m.update).toHaveBeenCalledTimes(1);
    expect(m.update.mock.calls[0][0].where).toEqual({ id: "p2" });
  });
  it("retencja szuka plików z usunieto = null w zapytaniach już zanonimizowanych", async () => {
    m.findMany.mockResolvedValue([{ zapytanieId: "z1" }, { zapytanieId: "z2" }]);
    expect(await zapytaniaZPlikamiDoUsuniecia(100)).toEqual(["z1", "z2"]);
    expect(m.findMany.mock.calls[0][0].where).toEqual({ usunieto: null, zapytanieId: { not: null }, zapytanie: { zanonimizowano: { not: null } } });
  });
});
