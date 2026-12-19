import { beforeEach, describe, expect, it, vi } from "vitest";
import { nowyKluczApi } from "@/lib/sekrety";

const m = vi.hoisted(() => ({ findUnique: vi.fn(), update: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ db: () => ({ kluczApi: m }) }));
const { instalatorZKlucza } = await import("@/lib/api/autoryzacja");

const k = nowyKluczApi();
const zadanie = () => new Request("https://x/api", { headers: { authorization: `Bearer ${k.jawny}` } });
const wpis = (statusKonta: string) => ({ id: "k1", instalatorId: "f1", prefiks: k.prefiks, skrot: k.skrot, uniewazniony: null, instalator: { statusKonta } });

describe("klucz API instalatora", () => {
  beforeEach(() => vi.clearAllMocks());
  it("działa dla aktywnej firmy", async () => {
    m.findUnique.mockResolvedValue(wpis("AKTYWNY"));
    expect(await instalatorZKlucza(zadanie())).toBe("f1");
  });
  it("przestaje działać od razu po zawieszeniu albo odrzuceniu firmy", async () => {
    for (const s of ["ZAWIESZONY", "ODRZUCONY", "ZGLOSZONY"]) {
      m.findUnique.mockResolvedValue(wpis(s));
      expect(await instalatorZKlucza(zadanie())).toBeNull();
    }
    expect(m.update).not.toHaveBeenCalled();
  });
});
