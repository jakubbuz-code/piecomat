import { describe, expect, it } from "vitest";
import { atrybucjaZFormularza, domenaOdsylacza, kanalZrodla, zbudujPierwszyDotyk } from "./atrybucja";

const host = "piecomat.pl";

describe("atrybucja – kanał źródła", () => {
  it("płatne (gclid / utm_medium=cpc), e-mail, społeczności, kampania", () => {
    expect(kanalZrodla({ maIdKlikniecia: true, odsylacz: "google.com", hostStrony: host })).toBe("platne");
    expect(kanalZrodla({ utm: { utm_medium: "cpc", utm_source: "google" }, odsylacz: null, hostStrony: host })).toBe("platne");
    expect(kanalZrodla({ utm: { utm_medium: "newsletter" }, odsylacz: null, hostStrony: host })).toBe("email");
    expect(kanalZrodla({ utm: { utm_source: "gmina-x" }, odsylacz: null, hostStrony: host })).toBe("kampania");
  });
  it("odsyłacz: wyszukiwarka, społeczności, wewnętrzne, inne strony, brak", () => {
    expect(kanalZrodla({ odsylacz: "google.pl", hostStrony: host })).toBe("wyszukiwarka");
    expect(kanalZrodla({ odsylacz: "m.facebook.com", hostStrony: host })).toBe("spolecznosci");
    expect(kanalZrodla({ odsylacz: "piecomat.pl", hostStrony: "www.piecomat.pl" })).toBe("wewnetrzne");
    expect(kanalZrodla({ odsylacz: "forum-budowlane.pl", hostStrony: host })).toBe("odeslanie");
    expect(kanalZrodla({ odsylacz: null, hostStrony: host })).toBe("bezposrednie");
  });
  it("domena odsyłacza bez ścieżki i parametrów", () => {
    expect(domenaOdsylacza("https://www.Google.pl/search?q=pompa+ciepla")).toBe("google.pl");
    expect(domenaOdsylacza("javascript:alert(1)")).toBeNull();
    expect(domenaOdsylacza("")).toBeNull();
  });
});

describe("atrybucja – pierwszy dotyk bez identyfikatorów", () => {
  it("zapisuje stronę wejścia bez parametrów, utm i kanał; nie zapisuje gclid ani pełnego odsyłacza", () => {
    const d = zbudujPierwszyDotyk("https://piecomat.pl/poradniki/pompa?utm_source=google&utm_medium=cpc&gclid=ABC123&kod=30-001", "https://www.google.pl/search?q=x", new Date("2026-12-12T10:00:00Z"));
    expect(d).toEqual({ kanal: "platne", wejscie: "/poradniki/pompa", odsylacz: "google.pl", utm_source: "google", utm_medium: "cpc", dzien: "2026-12-12" });
    expect(JSON.stringify(d)).not.toContain("ABC123");
    expect(JSON.stringify(d)).not.toContain("30-001");
  });
  it("tokeny w ścieżce wejścia są maskowane", () => {
    expect(zbudujPierwszyDotyk("https://piecomat.pl/strefa-klienta/eyJ.abc.def", null).wejscie).toBe("/strefa-klienta/[token]");
  });
});

describe("atrybucja – pola formularza (walidacja serwera)", () => {
  it("poprawne pola przechodzą, nieznane klucze są pomijane", () => {
    const json = JSON.stringify({ kanal: "wyszukiwarka", wejscie: "/poradniki/x?kod=1", odsylacz: "google.pl", utm_campaign: "zima", email: "a@b.pl", dzien: "2026-12-12" });
    expect(atrybucjaZFormularza("abcdefghij0123456789", json)).toEqual({
      przebieg: "abcdefghij0123456789",
      atrybucja: { kanal: "wyszukiwarka", wejscie: "/poradniki/x", odsylacz: "google.pl", utm_campaign: "zima", dzien: "2026-12-12" },
    });
  });
  it("śmieci nie blokują zapytania: zły JSON, nieznany kanał, zły przebieg = null", () => {
    expect(atrybucjaZFormularza("x", "{")).toEqual({ przebieg: null, atrybucja: null });
    expect(atrybucjaZFormularza(null, JSON.stringify({ kanal: "facebook-ads" }))).toEqual({ przebieg: null, atrybucja: null });
    expect(atrybucjaZFormularza(null, "x".repeat(2000)).atrybucja).toBeNull();
  });
});
