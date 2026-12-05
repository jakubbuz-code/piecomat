import { describe, expect, it } from "vitest";
import { adresPrywatny, sprawdzUrlWebhooka } from "@/lib/leady/bezpiecznyUrl";

describe("ochrona przed SSRF", () => {
  it("rozpoznaje adresy prywatne", () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "192.168.1.1", "172.16.0.1", "169.254.169.254", "::1", "fd00::1"]) expect(adresPrywatny(ip)).toBe(true);
    for (const ip of ["8.8.8.8", "185.10.10.10", "2a00:1450::1"]) expect(adresPrywatny(ip)).toBe(false);
  });
  it("odrzuca http, dane logowania i localhost", async () => {
    expect(await sprawdzUrlWebhooka("http://example.com/x")).toMatch(/https/);
    expect(await sprawdzUrlWebhooka("https://a:b@example.com/x")).toMatch(/loginu/);
    expect(await sprawdzUrlWebhooka("https://127.0.0.1/x")).toMatch(/prywatn/);
    expect(await sprawdzUrlWebhooka("nie-url")).toMatch(/Niepoprawny/);
  });
});
