import { timingSafeEqual } from "node:crypto";

/** Autoryzacja tras /api/cron/*: nagłówek „Authorization: Bearer $CRON_SECRET” (min. 16 znaków), porównanie w stałym czasie. */
export function cronAutoryzowany(naglowek: string | null, sekret: string | undefined = process.env.CRON_SECRET): boolean {
  const s = sekret ?? "";
  const otrzymany = (naglowek ?? "").replace(/^Bearer /, "");
  return s.length >= 16 && otrzymany.length === s.length && timingSafeEqual(Buffer.from(otrzymany), Buffer.from(s));
}
