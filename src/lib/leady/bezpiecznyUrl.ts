import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import type { AdresPrzypiety } from "@/lib/leady/kanaly";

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
  const r = await rozwiazAdresWebhooka(url);
  return r.ok ? null : r.blad;
}

/**
 * Sprawdza adres webhooka i zwraca IP do połączenia (wszystkie rekordy DNS muszą być publiczne).
 * Wysyłka łączy się dokładnie z tym IP (przypięcie), więc zmiana odpowiedzi DNS po sprawdzeniu nic nie daje.
 */
export async function rozwiazAdresWebhooka(url: string, szukaj: typeof lookup = lookup): Promise<AdresPrzypiety> {
  const nie = (blad: string) => ({ ok: false, blad }) as const;
  let u: URL;
  try { u = new URL(url); } catch { return nie("Niepoprawny adres URL."); }
  const dev = process.env.ALLOW_PRIVATE_WEBHOOKS === "true";
  if (u.protocol !== "https:" && !(dev && u.protocol === "http:")) return nie("Adres musi używać https://.");
  if (u.username || u.password) return nie("Adres nie może zawierać loginu ani hasła.");
  let adresy: { address: string; family: number }[];
  try {
    adresy = await szukaj(u.hostname.replace(/^\[|\]$/g, ""), { all: true });
  } catch {
    return nie("Nie można znaleźć serwera o tej nazwie.");
  }
  if (adresy.length === 0) return nie("Nie można znaleźć serwera o tej nazwie.");
  if (!dev && adresy.some((a) => adresPrywatny(a.address))) return nie("Adres wskazuje na sieć prywatną – niedozwolone.");
  return { ok: true, adres: adresy[0].address, rodzina: adresy[0].family === 6 ? 6 : 4 };
}
