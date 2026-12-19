import { createHash, randomBytes } from "node:crypto";

/** Jednorazowe linki (aktywacja konta, ustawienie hasła): jawny token tylko w e-mailu, w bazie skrót SHA-256. */
export const WAZNOSC_AKTYWACJI_GODZ = 72;
/** Link do zmiany hasła wysłany przez nadzór (konto ma już hasło) – krótsza ważność niż aktywacja. */
export const WAZNOSC_RESETU_HASLA_GODZ = 24;

/** Cele tokenów: „aktywacja” – pierwsze ustawienie hasła; „haslo” – zmiana hasła na prośbę, po potwierdzeniu przez nadzór. */
export const CELE_TOKENU = ["aktywacja", "haslo"] as const;
export type CelTokenu = (typeof CELE_TOKENU)[number];
export const poprawnyCel = (c: string): c is CelTokenu => (CELE_TOKENU as readonly string[]).includes(c);
export const waznoscGodz = (cel: CelTokenu) => (cel === "haslo" ? WAZNOSC_RESETU_HASLA_GODZ : WAZNOSC_AKTYWACJI_GODZ);

export const skrotTokenu = (jawny: string) => createHash("sha256").update(jawny).digest("hex");

export function nowyTokenJednorazowy(teraz = new Date(), waznoscGodz = WAZNOSC_AKTYWACJI_GODZ) {
  const jawny = randomBytes(32).toString("base64url");
  return { jawny, skrot: skrotTokenu(jawny), wygasa: new Date(teraz.getTime() + waznoscGodz * 3600_000) };
}

export const formatTokenu = (t: string) => /^[A-Za-z0-9_-]{43}$/.test(t);

export type StanTokenu = "ok" | "nieznany" | "wykorzystany" | "wygasl";
export function stanTokenu(t: { wygasa: Date; uzyto: Date | null; cel?: string } | null, teraz = new Date()): StanTokenu {
  if (!t || (t.cel !== undefined && !poprawnyCel(t.cel))) return "nieznany";
  if (t.uzyto) return "wykorzystany";
  return t.wygasa < teraz ? "wygasl" : "ok";
}
