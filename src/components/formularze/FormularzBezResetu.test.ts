import { describe, expect, it } from "vitest";
import { stanSukcesu } from "./FormularzBezResetu";

describe("stanSukcesu – kiedy formularz czyści pola", () => {
  it("błąd, błędy pól albo ok: false – bez czyszczenia", () => {
    expect(stanSukcesu(undefined)).toBe(false);
    expect(stanSukcesu({ blad: "Wybierz województwo." })).toBe(false);
    expect(stanSukcesu({ bledy: { kod: "Niepoprawny kod." } })).toBe(false);
    expect(stanSukcesu({ ok: false, blad: "x" })).toBe(false);
  });
  it("sukces – czyszczenie", () => {
    expect(stanSukcesu({ ok: "Zapisano." })).toBe(true);
    expect(stanSukcesu({ ok: true })).toBe(true);
    expect(stanSukcesu({ bledy: {} })).toBe(true);
  });
});
