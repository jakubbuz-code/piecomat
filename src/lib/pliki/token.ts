import { SignJWT, jwtVerify } from "jose";

/**
 * Link do dosyłania zdjęć do zapytania (bez logowania klienta). Numer zapytania jest kolejny, więc nie wystarcza:
 * link zawiera podpisany token z identyfikatorem zapytania, ważny 30 dni.
 */
const CEL = "piecomat:zdjecia";
export const WAZNOSC_LINKU_ZDJEC_DNI = 30;

function klucz(env: Record<string, string | undefined> = process.env) {
  const s = env.SESSION_SECRET;
  if (!s || s.length < 32) {
    if (env.NODE_ENV === "production" && env.DEMO_MODE !== "true") throw new Error("Brak SESSION_SECRET (min. 32 znaki)");
    return new TextEncoder().encode("tylko-tryb-demo-piecomat-zdjecia-000000");
  }
  return new TextEncoder().encode(`${s}:zdjecia`);
}

export const tokenZdjec = (zapytanieId: string, teraz = new Date()) =>
  new SignJWT({ zid: zapytanieId }).setProtectedHeader({ alg: "HS256" }).setAudience(CEL).setIssuedAt(Math.floor(teraz.getTime() / 1000))
    .setExpirationTime(Math.floor(teraz.getTime() / 1000) + WAZNOSC_LINKU_ZDJEC_DNI * 86400).sign(klucz());

export async function zapytanieZTokenu(token: string | null | undefined, teraz = new Date()): Promise<string | null> {
  if (!token || token.length > 1000) return null;
  try {
    const { payload } = await jwtVerify(token, klucz(), { audience: CEL, algorithms: ["HS256"], currentDate: teraz });
    return typeof payload.zid === "string" ? payload.zid : null;
  } catch {
    return null;
  }
}
