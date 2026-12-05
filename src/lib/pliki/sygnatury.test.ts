import { describe, expect, it } from "vitest";
import { LIMIT_ZDJECIA, MB, TYPY_DOKUMENTOW, TYPY_ZDJEC, oczyscNazwe, rozpoznajTyp, sprawdzPlik } from "@/lib/pliki/sygnatury";

const bajty = (...x: (number | string)[]) => new Uint8Array(x.flatMap((v) => (typeof v === "string" ? [...Buffer.from(v, "latin1")] : [v])));
const JPG = bajty(0xff, 0xd8, 0xff, 0xe0, 0, 0x10, "JFIF");
const PNG = bajty(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d);
const PDF = bajty("%PDF-1.7\n");
const HEIC = bajty(0, 0, 0, 0x18, "ftypheic", 0, 0, 0, 0);
const WEBP = bajty("RIFF", 0, 0, 0, 0, "WEBPVP8 ");

describe("rozpoznawanie typu po sygnaturze", () => {
  it("rozpoznaje JPG, PNG, PDF, HEIC i WebP", () => {
    expect(rozpoznajTyp(JPG)).toBe("image/jpeg");
    expect(rozpoznajTyp(PNG)).toBe("image/png");
    expect(rozpoznajTyp(PDF)).toBe("application/pdf");
    expect(rozpoznajTyp(HEIC)).toBe("image/heic");
    expect(rozpoznajTyp(WEBP)).toBe("image/webp");
  });
  it("nie ufa rozszerzeniu: HTML lub SVG z nazwą .jpg jest odrzucany", () => {
    const html = bajty("<html><script>alert(1)</script>");
    expect(rozpoznajTyp(html)).toBeNull();
    const w = sprawdzPlik({ nazwa: "kotlownia.jpg", bajty: html }, { dozwolone: TYPY_ZDJEC, maksBajtow: LIMIT_ZDJECIA });
    expect(w.ok).toBe(false);
    expect(rozpoznajTyp(bajty("<svg xmlns='http://www.w3.org/2000/svg'>"))).toBeNull();
  });
  it("odrzuca plik wykonywalny i ZIP", () => {
    expect(rozpoznajTyp(bajty("MZ", 0x90, 0))).toBeNull();
    expect(rozpoznajTyp(bajty("PK", 3, 4))).toBeNull();
  });
});

describe("limity", () => {
  it("odrzuca pusty i za duży plik", () => {
    expect(sprawdzPlik({ nazwa: "a.jpg", bajty: new Uint8Array() }, { dozwolone: TYPY_ZDJEC, maksBajtow: MB }).ok).toBe(false);
    const duzy = new Uint8Array(MB + 1);
    duzy.set(JPG);
    const w = sprawdzPlik({ nazwa: "a.jpg", bajty: duzy }, { dozwolone: TYPY_ZDJEC, maksBajtow: MB });
    expect(w).toEqual({ ok: false, blad: "a.jpg: plik większy niż 1 MB." });
  });
  it("dokumenty instalatora: HEIC niedozwolony, PDF dozwolony", () => {
    expect(sprawdzPlik({ nazwa: "oc.heic", bajty: HEIC }, { dozwolone: TYPY_DOKUMENTOW, maksBajtow: MB }).ok).toBe(false);
    expect(sprawdzPlik({ nazwa: "oc.pdf", bajty: PDF }, { dozwolone: TYPY_DOKUMENTOW, maksBajtow: MB })).toEqual({ ok: true, typ: "application/pdf" });
  });
});

describe("nazwa pliku", () => {
  it("usuwa ścieżki, znaki sterujące i HTML", () => {
    expect(oczyscNazwe("../../etc/passwd")).toBe("passwd");
    expect(oczyscNazwe("C:\\Users\\x\\foto.jpg")).toBe("foto.jpg");
    expect(oczyscNazwe("zdjęcie <b>1.jpg")).toBe("zdjęcie b1.jpg");
    expect(oczyscNazwe("\u0000\n")).toBe("plik");
    expect(oczyscNazwe("a".repeat(300))).toHaveLength(120);
  });
});
