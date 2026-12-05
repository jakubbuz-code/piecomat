import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Szyfrowanie sekretów w bazie (AES-256-GCM). Klucz z SECRETS_KEY (dowolny długi ciąg → SHA-256).
 * Format: v1.<iv base64url>.<tag base64url>.<dane base64url>
 */
function klucz(): Buffer {
  const k = process.env.SECRETS_KEY;
  if (!k || k.length < 32) {
    if (process.env.NODE_ENV === "production" && process.env.DEMO_MODE !== "true") throw new Error("Brak SECRETS_KEY (min. 32 znaki)");
    return createHash("sha256").update("tylko-dev-piecomat-sekrety").digest();
  }
  return createHash("sha256").update(k).digest();
}

export function zaszyfruj(jawny: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", klucz(), iv);
  const dane = Buffer.concat([c.update(jawny, "utf8"), c.final()]);
  return ["v1", iv.toString("base64url"), c.getAuthTag().toString("base64url"), dane.toString("base64url")].join(".");
}

export function odszyfruj(szyfr: string): string {
  const [w, iv, tag, dane] = szyfr.split(".");
  if (w !== "v1") throw new Error("Nieznany format sekretu");
  const d = createDecipheriv("aes-256-gcm", klucz(), Buffer.from(iv, "base64url"));
  d.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([d.update(Buffer.from(dane, "base64url")), d.final()]).toString("utf8");
}

export const losowySekret = (bajty = 32) => randomBytes(bajty).toString("base64url");

/** Klucze API instalatorów: pokazywane raz, w bazie tylko prefiks i skrót SHA-256. */
export function nowyKluczApi(): { jawny: string; prefiks: string; skrot: string } {
  const prefiks = randomBytes(4).toString("hex");
  const jawny = `pcm_${prefiks}_${randomBytes(24).toString("base64url")}`;
  return { jawny, prefiks, skrot: skrotKlucza(jawny) };
}

export const skrotKlucza = (jawny: string) => createHash("sha256").update(jawny).digest("hex");

export function prefiksKlucza(jawny: string): string | null {
  const m = /^pcm_([0-9a-f]{8})_[A-Za-z0-9_-]{20,}$/.exec(jawny);
  return m ? m[1] : null;
}

export function porownajSkrot(jawny: string, skrot: string): boolean {
  const a = Buffer.from(skrotKlucza(jawny), "hex");
  const b = Buffer.from(skrot, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}
