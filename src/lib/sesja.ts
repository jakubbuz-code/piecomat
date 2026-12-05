import "server-only";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export type RolaPanelu = "admin" | "nadzor" | "instalator";
export interface Sesja { email: string; imie: string; rola: RolaPanelu; instalatorId?: string }

const NAZWA = "pcm_sesja";
const klucz = () => {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) {
    if (process.env.NODE_ENV === "production" && process.env.DEMO_MODE !== "true") throw new Error("Brak SESSION_SECRET (min. 32 znaki)");
    return new TextEncoder().encode("tylko-tryb-demo-piecomat-klucz-sesji-000");
  }
  return new TextEncoder().encode(s);
};

/**
 * Konta pokazowe fazy A. W fazie B: użytkownicy w bazie, hasła argon2, 2FA (TOTP) dla nadzoru i admina.
 */
export const kontaDemo: (Sesja & { haslo: string })[] = [
  { email: "admin@demo.piecomat.pl", haslo: "demo", imie: "Admin (demo)", rola: "admin" },
  { email: "nadzor@demo.piecomat.pl", haslo: "demo", imie: "Nadzór techniczny (demo)", rola: "nadzor" },
  { email: "instalator@demo.piecomat.pl", haslo: "demo", imie: "Demo Instal Kraków", rola: "instalator", instalatorId: "i1" },
];

export async function zaloguj(email: string, haslo: string): Promise<Sesja | null> {
  if (process.env.DEMO_MODE !== "true") return null;
  const k = kontaDemo.find((x) => x.email === email.trim().toLowerCase() && x.haslo === haslo);
  if (!k) return null;
  const sesja: Sesja = { email: k.email, imie: k.imie, rola: k.rola, instalatorId: k.instalatorId };
  const token = await new SignJWT({ ...sesja }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("8h").sign(klucz());
  (await cookies()).set(NAZWA, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 8 * 3600 });
  return sesja;
}

export async function wyloguj() {
  (await cookies()).delete(NAZWA);
}

export async function pobierzSesje(): Promise<Sesja | null> {
  const t = (await cookies()).get(NAZWA)?.value;
  if (!t) return null;
  try {
    const { payload } = await jwtVerify(t, klucz());
    return payload as unknown as Sesja;
  } catch {
    return null;
  }
}

export async function wymagajRoli(...role: RolaPanelu[]): Promise<Sesja> {
  const s = await pobierzSesje();
  if (!s) redirect("/logowanie");
  if (!role.includes(s.rola)) redirect(s.rola === "instalator" ? "/instalator" : "/panel");
  return s;
}
