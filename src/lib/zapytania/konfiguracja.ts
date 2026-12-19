/**
 * Poprawka konfiguracji przez instalatora (sekcja 11): zmiana ilości, usunięcie i dodanie pozycji BOM.
 * Czysta funkcja – zwraca nowy BOM i czytelny opis zmian do historii (kto, kiedy, co). Ceny nie są tu ustalane:
 * cenę sprzedaży liczy cennik Piecomatu przy zamówieniu (sekcja 6), więc dodana pozycja ma cenę null.
 */
import { z } from "zod";
import { schematPozycjiBom } from "@/lib/hurtownie/zamowienia";

export type PozycjaBomZapytania = z.infer<typeof schematPozycjiBom> & { cena?: number | null; uwaga?: string };

export interface ZmianyBom {
  /** Nowe ilości dla kolejnych pozycji (indeks jak w BOM); null = bez zmian, 0 = usuń. */
  ilosci: (number | null)[];
  dodaj: { slug: string; nazwa: string; ilosc: number; jednostka: string; rodzaj: "urzadzenie" | "osprzet" | "komin" }[];
}

const MAKS_ILOSC = 1000;
const liczba = (n: number) => n.toLocaleString("pl-PL");

export function poprawBom(bom: unknown, zmiany: ZmianyBom): { ok: true; bom: PozycjaBomZapytania[]; opis: string[] } | { ok: false; blad: string } {
  const stary = Array.isArray(bom) ? bom : [];
  const nowy: PozycjaBomZapytania[] = [];
  const opis: string[] = [];
  for (let i = 0; i < stary.length; i++) {
    const r = schematPozycjiBom.safeParse(stary[i]);
    if (!r.success) return { ok: false, blad: `Pozycja BOM ${i + 1} ma niepoprawne dane – popraw ją przez nadzór.` };
    const p = { ...(stary[i] as PozycjaBomZapytania) };
    const n = zmiany.ilosci[i];
    if (n == null || n === p.ilosc) { nowy.push(p); continue; }
    if (!Number.isFinite(n) || n < 0 || n > MAKS_ILOSC) return { ok: false, blad: `Pozycja „${p.nazwa}”: ilość od 0 do ${MAKS_ILOSC}.` };
    if (n === 0) { opis.push(`usunięto: ${p.nazwa}`); continue; }
    opis.push(`${p.nazwa}: ${liczba(p.ilosc)} → ${liczba(n)} ${p.jednostka}`);
    nowy.push({ ...p, ilosc: n });
  }
  for (const d of zmiany.dodaj) {
    if (!(d.ilosc > 0 && d.ilosc <= MAKS_ILOSC)) return { ok: false, blad: `Dodawana pozycja „${d.nazwa}”: ilość od 0 do ${MAKS_ILOSC}.` };
    if (nowy.some((p) => p.slug === d.slug)) return { ok: false, blad: `„${d.nazwa}” jest już w zestawie – zmień ilość istniejącej pozycji.` };
    nowy.push({ nazwa: d.nazwa, ilosc: d.ilosc, jednostka: d.jednostka, rodzaj: d.rodzaj, slug: d.slug, cena: null, uwaga: "dodane przez instalatora" });
    opis.push(`dodano: ${d.nazwa} × ${liczba(d.ilosc)} ${d.jednostka}`);
  }
  if (!nowy.some((p) => p.rodzaj !== "montaz")) return { ok: false, blad: "Zestaw musi zawierać co najmniej jedną pozycję towaru." };
  return { ok: true, bom: nowy, opis };
}
