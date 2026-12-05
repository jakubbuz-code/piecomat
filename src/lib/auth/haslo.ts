import { randomBytes, scrypt as scryptCb, timingSafeEqual, type ScryptOptions } from "node:crypto";

const scrypt = (haslo: string, sol: Buffer, dl: number, o: ScryptOptions) =>
  new Promise<Buffer>((ok, blad) => scryptCb(haslo.normalize("NFKC"), sol, dl, o, (e, k) => (e ? blad(e) : ok(k))));

// scrypt z biblioteki standardowej Node: bez natywnych zależności, działa na zwykłym hostingu.
const N = 2 ** 15, R = 8, P = 1, DL = 32;
const opcje = (n: number, r: number, p: number): ScryptOptions => ({ N: n, r, p, maxmem: 128 * n * r * 2 });

export async function zahashujHaslo(haslo: string): Promise<string> {
  const sol = randomBytes(16);
  const k = await scrypt(haslo, sol, DL, opcje(N, R, P));
  return ["scrypt", N, R, P, sol.toString("base64url"), k.toString("base64url")].join("$");
}

export async function sprawdzHaslo(haslo: string, zapis: string | null | undefined): Promise<boolean> {
  const cz = (zapis ?? "").split("$");
  if (cz.length !== 6 || cz[0] !== "scrypt") return false;
  const [n, r, p] = cz.slice(1, 4).map(Number);
  const oczek = Buffer.from(cz[5], "base64url");
  const k = await scrypt(haslo, Buffer.from(cz[4], "base64url"), oczek.length, opcje(n, r, p));
  return k.length === oczek.length && timingSafeEqual(k, oczek);
}

/** Zasady hasła: min. 12 znaków, nie same cyfry, nie zawiera części e-maila przed „@”. */
export function bladHasla(haslo: string, email: string): string | null {
  if (haslo.length < 12) return "Hasło musi mieć co najmniej 12 znaków.";
  if (haslo.length > 200) return "Hasło jest za długie.";
  if (/^\d+$/.test(haslo)) return "Hasło nie może składać się z samych cyfr.";
  const login = email.split("@")[0]?.toLowerCase();
  if (login && login.length >= 4 && haslo.toLowerCase().includes(login)) return "Hasło nie może zawierać nazwy z adresu e-mail.";
  return null;
}
