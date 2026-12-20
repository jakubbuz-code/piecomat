import { describe, expect, it } from "vitest";
import { vcardPiecomatu } from "./vcard";

describe("vCard numeru Piecomatu", () => {
  it("zawiera numer, nazwę i zakończenia CRLF", () => {
    const v = vcardPiecomatu({ numer: "+48123456789", nazwa: "Piecomat", adres: "https://piecomat.pl/numer", notatka: "Dzwonimy z tego numeru; łączymy z instalatorem" });
    expect(v.startsWith("BEGIN:VCARD\r\nVERSION:3.0\r\n")).toBe(true);
    expect(v).toContain("TEL;TYPE=WORK,VOICE:+48123456789\r\n");
    expect(v).toContain("FN:Piecomat\r\n");
    expect(v).toContain("NOTE:Dzwonimy z tego numeru\\; łączymy z instalatorem");
    expect(v.trimEnd().endsWith("END:VCARD")).toBe(true);
  });
});
