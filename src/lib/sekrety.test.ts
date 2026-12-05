import { describe, expect, it } from "vitest";
import { nowyKluczApi, odszyfruj, porownajSkrot, prefiksKlucza, zaszyfruj } from "@/lib/sekrety";

describe("sekrety", () => {
  it("szyfrowanie jest odwracalne i losowe", () => {
    const a = zaszyfruj("tajne"), b = zaszyfruj("tajne");
    expect(a).not.toBe(b);
    expect(a).not.toContain("tajne");
    expect(odszyfruj(a)).toBe("tajne");
  });
  it("zmieniony szyfrogram jest odrzucany", () => {
    const s = zaszyfruj("tajne").split(".");
    s[3] = Buffer.from("inne").toString("base64url");
    expect(() => odszyfruj(s.join("."))).toThrow();
  });
  it("klucz API: prefiks i skrót, bez przechowywania jawnej wartości", () => {
    const k = nowyKluczApi();
    expect(prefiksKlucza(k.jawny)).toBe(k.prefiks);
    expect(porownajSkrot(k.jawny, k.skrot)).toBe(true);
    expect(porownajSkrot(k.jawny + "x", k.skrot)).toBe(false);
    expect(prefiksKlucza("pcm_zly")).toBeNull();
  });
});
