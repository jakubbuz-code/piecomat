import { describe, expect, it } from "vitest";
import { adresKlienta, limitDlaIp } from "@/lib/ip";

const h = (o: Record<string, string>) => new Headers(o);

describe("adres IP klienta (limity)", () => {
  it("ufa tylko X-Real-IP z nginx, ignoruje X-Forwarded-For ustawiany przez klienta", () => {
    expect(adresKlienta(h({ "x-real-ip": "203.0.113.7", "x-forwarded-for": "1.1.1.1, 203.0.113.7" }))).toBe("203.0.113.7");
    expect(adresKlienta(h({ "x-forwarded-for": "1.1.1.1" }))).toBeNull();
    expect(adresKlienta(h({}))).toBeNull();
  });
  it("odrzuca niepoprawne wartości i normalizuje IPv4 w zapisie IPv6", () => {
    expect(adresKlienta(h({ "x-real-ip": "nie-ip" }))).toBeNull();
    expect(adresKlienta(h({ "x-real-ip": "1.2.3.4, 5.6.7.8" }))).toBeNull();
    expect(adresKlienta(h({ "x-real-ip": "::ffff:198.51.100.2" }))).toBe("198.51.100.2");
    expect(adresKlienta(h({ "x-real-ip": "2001:DB8::1" }))).toBe("2001:db8::1");
  });
  it("brak IP → wspólny klucz i twardy limit globalny", () => {
    expect(limitDlaIp("1.2.3.4", { naIp: 3, globalnyBezIp: 10 })).toEqual({ klucz: "1.2.3.4", limit: 3 });
    expect(limitDlaIp(null, { naIp: 3, globalnyBezIp: 10 })).toEqual({ klucz: "brak-ip", limit: 10 });
  });
});
