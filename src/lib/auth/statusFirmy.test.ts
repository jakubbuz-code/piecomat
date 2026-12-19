import { describe, expect, it, vi } from "vitest";
import { pamiecStatusowFirm } from "@/lib/auth/statusFirmy";

describe("status firmy w sesji instalatora", () => {
  it("zawieszenie działa po upływie krótkiej pamięci podręcznej, a po unieważnieniu – od razu", async () => {
    let status: "AKTYWNY" | "ZAWIESZONY" = "AKTYWNY";
    let czas = 0;
    const wczytaj = vi.fn(async () => status);
    const p = pamiecStatusowFirm(wczytaj, { ttlMs: 15_000, zegar: () => czas });
    expect(await p.aktywna("f1")).toBe(true);
    status = "ZAWIESZONY";
    czas = 5_000;
    expect(await p.aktywna("f1")).toBe(true); // jeszcze z pamięci
    czas = 15_001;
    expect(await p.aktywna("f1")).toBe(false);
    status = "AKTYWNY";
    p.uniewaznij("f1");
    expect(await p.aktywna("f1")).toBe(true);
    expect(wczytaj).toHaveBeenCalledTimes(3);
  });
  it("odrzucona albo nieistniejąca firma nie jest aktywna", async () => {
    expect(await pamiecStatusowFirm(async () => "ODRZUCONY").aktywna("f")).toBe(false);
    expect(await pamiecStatusowFirm(async () => null).aktywna("f")).toBe(false);
  });
});
