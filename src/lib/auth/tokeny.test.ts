import { describe, expect, it } from "vitest";
import { formatTokenu, nowyTokenJednorazowy, skrotTokenu, stanTokenu } from "@/lib/auth/tokeny";

describe("tokeny jednorazowe", () => {
  it("w bazie tylko skrót, token losowy i ważny 72 h", () => {
    const t0 = new Date("2026-12-05T10:00:00Z");
    const a = nowyTokenJednorazowy(t0), b = nowyTokenJednorazowy(t0);
    expect(a.jawny).not.toBe(b.jawny);
    expect(a.skrot).toBe(skrotTokenu(a.jawny));
    expect(a.skrot).not.toContain(a.jawny);
    expect(formatTokenu(a.jawny)).toBe(true);
    expect(formatTokenu("../x")).toBe(false);
    expect(a.wygasa.toISOString()).toBe("2026-12-08T10:00:00.000Z");
  });
  it("stan: wykorzystany, wygasły, nieznany", () => {
    const teraz = new Date("2026-12-05T10:00:00Z");
    expect(stanTokenu(null, teraz)).toBe("nieznany");
    expect(stanTokenu({ wygasa: new Date("2026-12-06"), uzyto: new Date() }, teraz)).toBe("wykorzystany");
    expect(stanTokenu({ wygasa: new Date("2026-12-04"), uzyto: null }, teraz)).toBe("wygasl");
    expect(stanTokenu({ wygasa: new Date("2026-12-06"), uzyto: null }, teraz)).toBe("ok");
  });
});
