import "server-only";
import { SignJWT } from "jose";

export const kluczKonfiguracji2fa = () => new TextEncoder().encode(`${process.env.SESSION_SECRET ?? "tylko-tryb-demo-piecomat-klucz-sesji-000"}:2fa-konfiguracja`);

export const tokenKonfiguracji = (uid: string, s: string) =>
  new SignJWT({ uid, s }).setProtectedHeader({ alg: "HS256" }).setExpirationTime("10m").sign(kluczKonfiguracji2fa());
