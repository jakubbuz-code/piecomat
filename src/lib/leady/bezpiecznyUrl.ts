import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

/** Ochrona przed SSRF: webhook nie może wskazywać na adresy prywatne/lokalne (chyba że ALLOW_PRIVATE_WEBHOOKS=true w dev). */
export function adresPrywatny(ip: string): boolean {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split(".").map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  const v = ip.toLowerCase();
  return v === "::1" || v === "::" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80") || v.startsWith("::ffff:127.") || v.startsWith("::ffff:10.") || v.startsWith("::ffff:192.168.");
}

export async function sprawdzUrlWebhooka(url: string): Promise<string | null> {
  let u: URL;
  try { u = new URL(url); } catch { return "Niepoprawny adres URL."; }
  const dev = process.env.ALLOW_PRIVATE_WEBHOOKS === "true";
  if (u.protocol !== "https:" && !(dev && u.protocol === "http:")) return "Adres musi używać https://.";
  if (u.username || u.password) return "Adres nie może zawierać loginu ani hasła.";
  if (dev) return null;
  try {
    const adresy = await lookup(u.hostname, { all: true });
    if (adresy.length === 0 || adresy.some((a) => adresPrywatny(a.address))) return "Adres wskazuje na sieć prywatną – niedozwolone.";
  } catch {
    return "Nie można znaleźć serwera o tej nazwie.";
  }
  return null;
}
