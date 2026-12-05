import { SignJWT, jwtVerify } from "jose";

/**
 * Link do strefy klienta (bez logowania hasłem): podpisany token z identyfikatorem zapytania i terminem ważności.
 * Osobny cel (audience) i klucz pochodny – token do zdjęć nie otwiera strefy i odwrotnie.
 */
const CEL = "piecomat:strefa";
export const WAZNOSC_LINKU_STREFY_DNI = 90;

function klucz(env: Record<string, string | undefined> = process.env) {
  const s = env.SESSION_SECRET;
  if (!s || s.length < 32) {
    if (env.NODE_ENV === "production" && env.DEMO_MODE !== "true") throw new Error("Brak SESSION_SECRET (min. 32 znaki)");
    return new TextEncoder().encode("tylko-tryb-demo-piecomat-strefa-klienta");
  }
  return new TextEncoder().encode(`${s}:strefa`);
}

/**
 * Token strefy. `wersja` = Zapytanie.wersjaTokenuStrefy – podbicie wersji (np. anonimizacja RODO) unieważnia
 * wszystkie wcześniej wydane linki. Tokeny bez claimu wersji traktujemy jak wersję 0.
 */
export const tokenStrefy = (zapytanieId: string, wersja = 0, teraz = new Date()) =>
  new SignJWT({ zid: zapytanieId, wer: wersja }).setProtectedHeader({ alg: "HS256" }).setAudience(CEL).setIssuedAt(Math.floor(teraz.getTime() / 1000))
    .setExpirationTime(Math.floor(teraz.getTime() / 1000) + WAZNOSC_LINKU_STREFY_DNI * 86400).sign(klucz());

export async function zapytanieZTokenuStrefy(token: string | null | undefined, teraz = new Date()): Promise<{ zid: string; wersja: number } | null> {
  if (!token || token.length > 1000) return null;
  try {
    const { payload } = await jwtVerify(token, klucz(), { audience: CEL, algorithms: ["HS256"], currentDate: teraz });
    if (typeof payload.zid !== "string") return null;
    const wer = payload.wer ?? 0;
    if (typeof wer !== "number" || !Number.isSafeInteger(wer) || wer < 0) return null;
    return { zid: payload.zid, wersja: wer };
  } catch {
    return null;
  }
}
