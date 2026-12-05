import { describe, expect, it } from "vitest";
import { parametryPubliczne, zParametrami } from "@/lib/parametry";

describe("parametry adresu", () => {
  it("dochód i rodzaj gospodarstwa nie trafiają do linków ani pól ukrytych", () => {
    const sp = { kod: "32-020", metraz: "140", dochod: "2500", gosp: "jednoosobowe", lista: ["a", "b"] };
    const q = new URLSearchParams(zParametrami(sp, { kat: "kociol-pellet", dochod: "1" }));
    expect(q.get("kod")).toBe("32-020");
    expect(q.get("kat")).toBe("kociol-pellet");
    expect(q.has("dochod")).toBe(false);
    expect(q.has("gosp")).toBe(false);
    expect(parametryPubliczne(sp)).toEqual({ kod: "32-020", metraz: "140" });
  });
});
