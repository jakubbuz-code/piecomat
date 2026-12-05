/**
 * Sprawdzanie plików przesyłanych przez klientów i instalatorów.
 * Typ ustalamy z sygnatury (pierwszych bajtów), nie z rozszerzenia ani z nagłówka Content-Type przeglądarki.
 */

export type TypPliku = "image/jpeg" | "image/png" | "image/webp" | "image/heic" | "application/pdf";

export const ETYKIETY_TYPOW: Record<TypPliku, string> = {
  "image/jpeg": "JPG",
  "image/png": "PNG",
  "image/webp": "WebP",
  "image/heic": "HEIC",
  "application/pdf": "PDF",
};

/** Zdjęcia do zapytania (sekcja 11): zdjęcia z telefonu i dokumenty (rachunki, świadectwo energetyczne). */
export const TYPY_ZDJEC: TypPliku[] = ["image/jpeg", "image/png", "image/webp", "image/heic", "application/pdf"];
/** Certyfikaty i polisa OC instalatora. */
export const TYPY_DOKUMENTOW: TypPliku[] = ["application/pdf", "image/jpeg", "image/png"];

export const MB = 1024 * 1024;
export const LIMIT_ZDJECIA = 10 * MB;
export const LIMIT_DOKUMENTU = 4 * MB;
export const MAKS_PLIKOW_ZAPYTANIA = 20;

/** Obrazy, które przeglądarka wyświetli bezpiecznie jako <img> (HEIC nie, PDF zawsze do pobrania). */
export const TYPY_PODGLADU: TypPliku[] = ["image/jpeg", "image/png", "image/webp"];

const zaczynaSie = (b: Uint8Array, wzor: number[], od = 0) => b.length >= od + wzor.length && wzor.every((x, i) => b[od + i] === x);
const ascii = (b: Uint8Array, od: number, dl: number) => String.fromCharCode(...b.subarray(od, od + dl));

const MARKI_HEIC = new Set(["heic", "heix", "heim", "heis", "hevc", "hevx", "mif1", "msf1"]);

export function rozpoznajTyp(b: Uint8Array): TypPliku | null {
  if (zaczynaSie(b, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (zaczynaSie(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (b.length >= 12 && ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WEBP") return "image/webp";
  if (b.length >= 12 && ascii(b, 4, 4) === "ftyp" && MARKI_HEIC.has(ascii(b, 8, 4))) return "image/heic";
  if (ascii(b, 0, 5) === "%PDF-") return "application/pdf";
  return null;
}

/** Nazwa do wyświetlenia: bez ścieżek, znaków sterujących i HTML; maks. 120 znaków. Na dysku plik ma losową nazwę. */
export function oczyscNazwe(nazwa: string): string {
  const baza = nazwa.split(/[\\/]/).pop() ?? "";
  const czysta = baza.normalize("NFC").replace(/[\u0000-\u001f\u007f<>"'`]/g, "").replace(/\s+/g, " ").trim();
  return (czysta || "plik").slice(0, 120);
}

export type WynikSprawdzenia = { ok: true; typ: TypPliku } | { ok: false; blad: string };

export function sprawdzPlik(p: { nazwa: string; bajty: Uint8Array }, o: { dozwolone: TypPliku[]; maksBajtow: number }): WynikSprawdzenia {
  const nazwa = oczyscNazwe(p.nazwa);
  if (p.bajty.length === 0) return { ok: false, blad: `${nazwa}: plik jest pusty.` };
  if (p.bajty.length > o.maksBajtow) return { ok: false, blad: `${nazwa}: plik większy niż ${Math.round(o.maksBajtow / MB)} MB.` };
  const typ = rozpoznajTyp(p.bajty);
  if (!typ || !o.dozwolone.includes(typ)) {
    return { ok: false, blad: `${nazwa}: niedozwolony typ pliku (dozwolone: ${o.dozwolone.map((t) => ETYKIETY_TYPOW[t]).join(", ")}).` };
  }
  return { ok: true, typ };
}
