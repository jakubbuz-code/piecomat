import { describe, expect, it } from "vitest";
import { bezpiecznyTemat, linkAktywacyjny, noweZapytanieInstalatora, potwierdzenieZapytania, poradnik } from "@/lib/email/szablony";

describe("szablony e-maili", () => {
  it("potwierdzenie zapytania: numer, link do zdjęć, informacja o szacunku", () => {
    const t = potwierdzenieZapytania({ numer: "PCM-2026-00001", imie: "Anna", linkZdjec: "https://piecomat.pl/zdjecia?t=abc", godziny: { od: "10:00", do: "18:00", dni: "pon–pt" } });
    expect(t.temat).toBe("Mamy Twoje zapytanie PCM-2026-00001");
    expect(t.tekst).toContain("https://piecomat.pl/zdjecia?t=abc");
    expect(t.tekst).toContain("szacunkiem");
    expect(t.tekst).toContain("Nie jest związany z programem rządowym");
  });
  it("e-mail do instalatora nie zawiera danych kontaktowych klienta", () => {
    const t = noweZapytanieInstalatora({ numer: "PCM-2026-00001", kategoria: "kociol-pellet", wojewodztwo: "małopolskie", powiat: "wielicki", terminPrzyjecia: null, linkPanelu: "https://piecomat.pl/instalator/zapytania/PCM-2026-00001" });
    expect(t.tekst).not.toMatch(/\d{9}|@/);
    expect(t.tekst).toContain("po przyjęciu");
  });
  it("temat bez znaków nowej linii (wstrzyknięcie nagłówków)", () => {
    expect(bezpiecznyTemat("Zgłoszenie\r\nBcc: x@y.pl")).toBe("Zgłoszenie Bcc: x@y.pl");
  });
  it("link aktywacyjny i poradnik bez pliku", () => {
    expect(linkAktywacyjny({ firma: "Instal", link: "https://x/konto/aktywuj/t", waznyGodz: 72 }).tekst).toContain("ważny 72 godzin");
    expect(poradnik({ maPlik: false, dataAktualizacji: null }).tekst).toContain("w przygotowaniu");
  });
});

describe("maskowanie tokenów w skrzynce nadawczej", () => {
  it("ukrywa token aktywacji/zmiany hasła i link do zdjęć, zostawia resztę treści", async () => {
    const { maskujTokeny } = await import("@/lib/email/szablony");
    const jawny = "Abc_def-123".padEnd(43, "x");
    const a = maskujTokeny(linkAktywacyjny({ firma: "Instal", link: `https://piecomat.pl/konto/aktywuj/${jawny}`, waznyGodz: 72 }).tekst);
    expect(a).not.toContain(jawny);
    expect(a).toContain("https://piecomat.pl/konto/aktywuj/[ukryto]");
    const jwt = "eyJhbGciOiJIUzI1NiJ9.eyJ6aWQiOiJ4In0.sig-_x";
    const z = maskujTokeny(potwierdzenieZapytania({ numer: "PCM-1", imie: "Jan", linkZdjec: `https://piecomat.pl/zdjecia?t=${jwt}`, godziny: { od: "8", do: "16", dni: "pn–pt" } }).tekst);
    expect(z).not.toContain(jwt);
    expect(z).toContain("/zdjecia?t=[ukryto]");
    expect(z).toContain("PCM-1");
  });
});
