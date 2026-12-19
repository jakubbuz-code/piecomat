import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/** TOTP (RFC 6238, HMAC-SHA1, 6 cyfr, krok 30 s) – zgodny z Google Authenticator, Authy, 1Password itp. */

const ALFABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32(b: Buffer): string {
  let bity = 0;
  let wartosc = 0;
  let wynik = "";
  for (const bajt of b) {
    wartosc = ((wartosc << 8) | bajt) & 0xffff;
    bity += 8;
    while (bity >= 5) {
      wynik += ALFABET[(wartosc >>> (bity - 5)) & 31];
      bity -= 5;
    }
  }
  if (bity > 0) wynik += ALFABET[(wartosc << (5 - bity)) & 31];
  return wynik;
}

export function zBase32(s: string): Buffer {
  const czyste = s.toUpperCase().replace(/[\s=-]/g, "");
  let bity = 0;
  let wartosc = 0;
  const wynik: number[] = [];
  for (const z of czyste) {
    const i = ALFABET.indexOf(z);
    if (i < 0) throw new Error("Niepoprawny klucz base32");
    wartosc = ((wartosc << 5) | i) & 0xffff;
    bity += 5;
    if (bity >= 8) {
      wynik.push((wartosc >>> (bity - 8)) & 255);
      bity -= 8;
    }
  }
  return Buffer.from(wynik);
}

export const nowySekretTotp = () => base32(randomBytes(20));

export function kodTotp(klucz: Buffer, czasMs: number, cyfry = 6, krokS = 30): string {
  const licznik = Buffer.alloc(8);
  licznik.writeBigUInt64BE(BigInt(Math.floor(czasMs / 1000 / krokS)));
  const h = createHmac("sha1", klucz).update(licznik).digest();
  const o = h[h.length - 1] & 15;
  const liczba = (h.readUInt32BE(o) & 0x7fffffff) % 10 ** cyfry;
  return String(liczba).padStart(cyfry, "0");
}

/** Sprawdza kod z tolerancją ±1 kroku (różnica zegarów). */
export function sprawdzTotp(sekretBase32: string, kod: string, czasMs = Date.now()): boolean {
  const k = kod.replace(/\s/g, "");
  if (!/^\d{6}$/.test(k)) return false;
  const klucz = zBase32(sekretBase32);
  return [-1, 0, 1].some((d) => timingSafeEqual(Buffer.from(kodTotp(klucz, czasMs + d * 30_000)), Buffer.from(k)));
}

export const adresOtpauth = (sekret: string, email: string, wydawca = "Piecomat") =>
  `otpauth://totp/${encodeURIComponent(`${wydawca}:${email}`)}?secret=${sekret}&issuer=${encodeURIComponent(wydawca)}&algorithm=SHA1&digits=6&period=30`;
