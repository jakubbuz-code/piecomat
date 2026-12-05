import { describe, expect, it } from "vitest";
import { bladHasla, sprawdzHaslo, zahashujHaslo } from "./haslo";
import { base32, kodTotp, nowySekretTotp, sprawdzTotp, zBase32 } from "./totp";

describe("hasła (scrypt)", () => {
  it("weryfikuje poprawne i odrzuca złe", async () => {
    const h = await zahashujHaslo("długie-hasło-testowe-ąę");
    expect(h.startsWith("scrypt$")).toBe(true);
    expect(await sprawdzHaslo("długie-hasło-testowe-ąę", h)).toBe(true);
    expect(await sprawdzHaslo("długie-hasło-testowe-ae", h)).toBe(false);
    expect(await sprawdzHaslo("cokolwiek", null)).toBe(false);
  });
  it("zasady hasła", () => {
    expect(bladHasla("krotkie", "a@b.pl")).not.toBeNull();
    expect(bladHasla("123456789012345", "a@b.pl")).not.toBeNull();
    expect(bladHasla("janek-ma-kota-123", "janek@firma.pl")).not.toBeNull();
    expect(bladHasla("zielony-pies-na-dachu", "janek@firma.pl")).toBeNull();
  });
});

describe("TOTP (RFC 6238)", () => {
  // Wektory z RFC 6238, dodatek B: klucz ASCII "12345678901234567890", SHA1, 8 cyfr.
  const klucz = Buffer.from("12345678901234567890");
  it("wektory RFC", () => {
    expect(kodTotp(klucz, 59_000, 8)).toBe("94287082");
    expect(kodTotp(klucz, 1111111109_000, 8)).toBe("07081804");
    expect(kodTotp(klucz, 20000000000_000, 8)).toBe("65353130");
  });
  it("base32 w obie strony", () => {
    expect(base32(klucz)).toBe("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
    expect(zBase32("gezd gnbv gy3t qojq gezd gnbv gy3t qojq").equals(klucz)).toBe(true);
  });
  it("sprawdzenie z tolerancją jednego kroku", () => {
    const s = nowySekretTotp();
    const t = 1_800_000_000_000;
    const kod = kodTotp(zBase32(s), t);
    expect(sprawdzTotp(s, kod, t)).toBe(true);
    expect(sprawdzTotp(s, kod, t + 30_000)).toBe(true);
    expect(sprawdzTotp(s, kod, t + 90_000)).toBe(false);
    expect(sprawdzTotp(s, "12345", t)).toBe(false);
  });
});
