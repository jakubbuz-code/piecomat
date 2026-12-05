import { isIP } from "node:net";

/**
 * Adres IP klienta do limitów i logów. Ufamy wyłącznie nagłówkowi X-Real-IP, który nasz nginx nadpisuje
 * wartością $remote_addr (deploy/nginx-staging.sh). X-Forwarded-For jest ignorowany – jego pierwszy wpis ustawia klient.
 * Brak albo niepoprawny X-Real-IP (np. uruchomienie bez nginx) → null: wtedy obowiązuje wspólny limit globalny.
 */
export function adresKlienta(h: { get(nazwa: string): string | null }): string | null {
  const v = h.get("x-real-ip")?.trim() ?? "";
  if (!v || v.length > 45 || !isIP(v)) return null;
  // IPv4 zapisany jako IPv6 (::ffff:1.2.3.4) liczymy jak IPv4, żeby jeden klient nie miał dwóch liczników.
  const m = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(v);
  return m && isIP(m[1]) === 4 ? m[1] : v.toLowerCase();
}

export const KLUCZ_BEZ_IP = "brak-ip";

/** Klucz i próg limitu: osobny licznik dla każdego IP, a dla żądań bez IP – jeden wspólny, twardy limit globalny. */
export function limitDlaIp(ip: string | null, o: { naIp: number; globalnyBezIp: number }): { klucz: string; limit: number } {
  return ip ? { klucz: ip, limit: o.naIp } : { klucz: KLUCZ_BEZ_IP, limit: o.globalnyBezIp };
}
