import { describe, expect, it } from "vitest";
import { formatNip, poprawnyNip } from "@/lib/instalatorzy/nip";
import { poleZgloszenia, schematZgloszenia } from "@/lib/instalatorzy/zgloszenie";
import { zmianaStatusuKonta } from "@/lib/instalatorzy/statusy";

describe("NIP", () => {
  it("sprawdza sumę kontrolną", () => {
    expect(poprawnyNip("1234563218")).toBe(true);
    expect(poprawnyNip("123-456-32-18")).toBe(true);
    expect(poprawnyNip("PL1234563218")).toBe(true);
    expect(poprawnyNip("1234563219")).toBe(false);
    expect(poprawnyNip("0000000000")).toBe(false);
    expect(poprawnyNip("12345")).toBe(false);
    expect(formatNip("1234563218")).toBe("123-456-32-18");
  });
});

const schemat = schematZgloszenia({ wojewodztwa: ["12", "14"], kategorie: ["kociol-pellet"] });
const fd = (pola: [string, string][]) => {
  const f = new FormData();
  for (const [k, v] of pola) f.append(k, v);
  return f;
};
const poprawne: [string, string][] = [
  ["nip", "123-456-32-18"], ["firma", "Instal Sp. z o.o."], ["adres", "ul. Prosta 1, Kraków"], ["wojewodztwo", "12"],
  ["kategoria", "kociol-pellet"], ["certNazwa", ""], ["certData", ""], ["ocData", "2027-06-30"], ["osoba", "Jan Kowalski"],
  ["telefon", "+48 600 100 200"], ["email", "Jan@Firma.pl"], ["odbior", "webhook"], ["umowa", "tak"],
];

describe("zgłoszenie instalatora", () => {
  it("przyjmuje poprawne dane, normalizuje NIP, telefon i e-mail, pomija pusty wiersz certyfikatu", () => {
    const w = schemat.safeParse(poleZgloszenia(fd(poprawne), () => false));
    expect(w.success).toBe(true);
    expect(w.data).toMatchObject({ nip: "1234563218", telefon: "600100200", email: "jan@firma.pl", certyfikaty: [] });
  });
  it("odrzuca błędny NIP, brak umowy, nieznane województwo i kategorię", () => {
    const zle = poprawne.map(([k, v]) => [k, k === "nip" ? "1234563219" : k === "umowa" ? "" : k === "wojewodztwo" ? "99" : k === "kategoria" ? "<script>" : v] as [string, string]);
    const w = schemat.safeParse(poleZgloszenia(fd(zle), () => false));
    expect(w.success).toBe(false);
    const sciezki = w.error!.issues.map((i) => i.path[0]);
    expect(sciezki).toEqual(expect.arrayContaining(["nip", "umowa", "wojewodztwa", "kategorie"]));
  });
  it("certyfikat z samym plikiem wymaga nazwy", () => {
    const w = schemat.safeParse(poleZgloszenia(fd(poprawne), (i) => i === 0));
    expect(w.success).toBe(false);
  });
});

describe("status konta instalatora", () => {
  it("aktywacja tylko po sprawdzeniu NIP", () => {
    expect(zmianaStatusuKonta("ZGLOSZONY", "AKTYWNY", { nipSprawdzony: false }).ok).toBe(false);
    expect(zmianaStatusuKonta("ZGLOSZONY", "AKTYWNY", { nipSprawdzony: true }).ok).toBe(true);
  });
  it("odrzucenie i zawieszenie wymagają powodu; niedozwolone przejścia są blokowane", () => {
    expect(zmianaStatusuKonta("ZGLOSZONY", "ODRZUCONY", { nipSprawdzony: false }).ok).toBe(false);
    expect(zmianaStatusuKonta("ZGLOSZONY", "ODRZUCONY", { nipSprawdzony: false, powod: "Brak polisy OC" }).ok).toBe(true);
    expect(zmianaStatusuKonta("AKTYWNY", "ZAWIESZONY", { nipSprawdzony: true, powod: "Skargi" }).ok).toBe(true);
    expect(zmianaStatusuKonta("ODRZUCONY", "AKTYWNY", { nipSprawdzony: true }).ok).toBe(false);
    expect(zmianaStatusuKonta("AKTYWNY", "ZGLOSZONY", { nipSprawdzony: true }).ok).toBe(false);
  });
});
