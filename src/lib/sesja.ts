import "server-only";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { bazaDostepna, db } from "@/lib/db";
import { sprawdzHaslo } from "@/lib/auth/haslo";
import { sprawdzTotp } from "@/lib/auth/totp";
import { odszyfruj } from "@/lib/sekrety";
import { pamiecStatusowFirm } from "@/lib/auth/statusFirmy";

export type RolaPanelu = "admin" | "nadzor" | "instalator";
export interface Sesja {
  email: string;
  imie: string;
  rola: RolaPanelu;
  instalatorId?: string;
  uid?: string; // konto z bazy (brak = konto demo)
  ustaw2fa?: boolean; // nadzór/admin bez skonfigurowanego 2FA: dostęp tylko do /konto/2fa
}

const NAZWA = "pcm_sesja";
const NAZWA_2FA = "pcm_2fa"; // krok pośredni: hasło poprawne, czekamy na kod
const LIMIT_PROB = 5;
const OKNO_PROB_MIN = 15;

const klucz = () => {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) {
    if (process.env.NODE_ENV === "production" && process.env.DEMO_MODE !== "true") throw new Error("Brak SESSION_SECRET (min. 32 znaki)");
    return new TextEncoder().encode("tylko-tryb-demo-piecomat-klucz-sesji-000");
  }
  return new TextEncoder().encode(s);
};

const opcjeCiastka = (maxAge: number) => ({ httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/", maxAge });

/** Konta pokazowe (tylko DEMO_MODE=true, bez 2FA). Prawdziwe konta są w tabeli Uzytkownik. */
export const kontaDemo: (Sesja & { haslo: string })[] = [
  { email: "admin@demo.piecomat.pl", haslo: "demo", imie: "Admin (demo)", rola: "admin" },
  { email: "nadzor@demo.piecomat.pl", haslo: "demo", imie: "Nadzór techniczny (demo)", rola: "nadzor" },
  { email: "instalator@demo.piecomat.pl", haslo: "demo", imie: "Demo Instal Kraków", rola: "instalator", instalatorId: "i1" },
];

async function ustawSesje(s: Sesja) {
  const token = await new SignJWT({ ...s }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("8h").sign(klucz());
  (await cookies()).set(NAZWA, token, opcjeCiastka(8 * 3600));
}

const audyt = (akcja: string, email: string, uzytkownikId?: string) =>
  bazaDostepna() ? db().logAudytu.create({ data: { akcja, obiekt: "Uzytkownik", obiektId: email, uzytkownikId } }) : Promise.resolve();

async function zaDuzoProb(email: string): Promise<boolean> {
  if (!bazaDostepna()) return false;
  const od = new Date(Date.now() - OKNO_PROB_MIN * 60_000);
  const ile = await db().logAudytu.count({ where: { akcja: { in: ["logowanie.nieudane", "logowanie.2fa.nieudane"] }, obiektId: email, kiedy: { gte: od } } });
  return ile >= LIMIT_PROB;
}

const ROLE: Record<string, RolaPanelu> = { ADMIN: "admin", NADZOR: "nadzor", INSTALATOR: "instalator" };

type Uzytkownik = { id: string; email: string; imie: string | null; rola: string; instalatorId: string | null; totpSekret: string | null };
const sesjaZKonta = (u: Uzytkownik): Sesja => {
  const rola = ROLE[u.rola] ?? "instalator";
  return { email: u.email, imie: u.imie ?? u.email, rola, instalatorId: u.instalatorId ?? undefined, uid: u.id, ustaw2fa: rola !== "instalator" && !u.totpSekret };
};

export type WynikLogowania = { rodzaj: "ok"; sesja: Sesja } | { rodzaj: "kod2fa" } | { rodzaj: "blad"; komunikat: string };
const ZLE = { rodzaj: "blad", komunikat: "Nieprawidłowy e-mail lub hasło." } as const;
const ZABLOKOWANE = { rodzaj: "blad", komunikat: `Za dużo nieudanych prób. Spróbuj ponownie za ${OKNO_PROB_MIN} minut.` } as const;

export async function zaloguj(emailWpisany: string, haslo: string): Promise<WynikLogowania> {
  const email = emailWpisany.trim().toLowerCase();
  if (!email || !haslo) return ZLE;
  if (await zaDuzoProb(email)) return ZABLOKOWANE;

  const u = bazaDostepna() ? await db().uzytkownik.findUnique({ where: { email }, include: { instalator: { select: { statusKonta: true } } } }) : null;
  if (u) {
    if (!(await sprawdzHaslo(haslo, u.hasloHash))) { await audyt("logowanie.nieudane", email, u.id); return ZLE; }
    // Firma zawieszona albo odrzucona przez nadzór: logowanie zablokowane.
    if (u.rola === "INSTALATOR" && u.instalator && u.instalator.statusKonta !== "AKTYWNY") {
      await audyt("logowanie.konto.nieaktywne", email, u.id);
      return { rodzaj: "blad", komunikat: "Konto firmy jest nieaktywne. Skontaktuj się z nami." };
    }
    const s = sesjaZKonta(u);
    if (s.rola !== "instalator" && u.totpSekret) {
      const t = await new SignJWT({ uid: u.id }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("5m").sign(klucz());
      (await cookies()).set(NAZWA_2FA, t, opcjeCiastka(300));
      return { rodzaj: "kod2fa" };
    }
    await ustawSesje(s);
    await audyt("logowanie.udane", email, u.id);
    return { rodzaj: "ok", sesja: s };
  }

  if (process.env.DEMO_MODE === "true") {
    const k = kontaDemo.find((x) => x.email === email && x.haslo === haslo);
    if (k) {
      const s: Sesja = { email: k.email, imie: k.imie, rola: k.rola, instalatorId: k.instalatorId };
      await ustawSesje(s);
      return { rodzaj: "ok", sesja: s };
    }
  }
  await audyt("logowanie.nieudane", email);
  return ZLE;
}

/** Drugi krok logowania nadzoru/admina: kod z aplikacji uwierzytelniającej. */
export async function potwierdzKod2fa(kod: string): Promise<WynikLogowania> {
  const c = await cookies();
  const t = c.get(NAZWA_2FA)?.value;
  let uid: string | undefined;
  try { uid = t ? ((await jwtVerify(t, klucz())).payload.uid as string) : undefined; } catch { uid = undefined; }
  if (!uid || !bazaDostepna()) return { rodzaj: "blad", komunikat: "Sesja logowania wygasła. Zaloguj się ponownie." };
  const u = await db().uzytkownik.findUnique({ where: { id: uid } });
  if (!u?.totpSekret) return { rodzaj: "blad", komunikat: "Sesja logowania wygasła. Zaloguj się ponownie." };
  if (await zaDuzoProb(u.email)) { c.delete(NAZWA_2FA); return ZABLOKOWANE; }
  if (!sprawdzTotp(odszyfruj(u.totpSekret), kod)) { await audyt("logowanie.2fa.nieudane", u.email, u.id); return { rodzaj: "blad", komunikat: "Nieprawidłowy kod." }; }
  c.delete(NAZWA_2FA);
  const s = sesjaZKonta(u);
  await ustawSesje(s);
  await audyt("logowanie.udane", u.email, u.id);
  return { rodzaj: "ok", sesja: s };
}

/** Po skonfigurowaniu 2FA: nowa sesja bez ograniczenia. */
export async function odswiezSesje(uid: string) {
  const u = await db().uzytkownik.findUniqueOrThrow({ where: { id: uid } });
  await ustawSesje(sesjaZKonta(u));
}

export async function wyloguj() {
  const c = await cookies();
  c.delete(NAZWA);
  c.delete(NAZWA_2FA);
}

export async function pobierzSesje(): Promise<Sesja | null> {
  const t = (await cookies()).get(NAZWA)?.value;
  if (!t) return null;
  try {
    const { payload } = await jwtVerify(t, klucz());
    const s = payload as unknown as Sesja;
    // Sesja konta pokazowego (bez uid z tabeli Uzytkownik) działa tylko w trybie demo (AUD-032).
    if (!s.uid && process.env.DEMO_MODE !== "true") return null;
    return s;
  } catch {
    return null;
  }
}

const statusyFirm = pamiecStatusowFirm(async (id) => (await db().instalator.findUnique({ where: { id }, select: { statusKonta: true } }))?.statusKonta ?? null);

/** Po zmianie statusu konta firmy przez nadzór – sesje tej firmy sprawdzą status w bazie przy następnym żądaniu. */
export const uniewaznijStatusFirmy = (instalatorId: string) => statusyFirm.uniewaznij(instalatorId);

/**
 * Czy sesja jest nadal ważna: konto instalatora z bazy działa tylko, dopóki firma jest aktywna
 * (zawieszenie lub odrzucenie przez nadzór działa od razu, bez czekania na wygaśnięcie ciasteczka).
 */
export async function sesjaWazna(s: Sesja): Promise<boolean> {
  if (s.rola !== "instalator" || !s.uid) return true; // konta demo nie mają firmy w bazie
  if (!s.instalatorId || !bazaDostepna()) return false;
  return statusyFirm.aktywna(s.instalatorId);
}

export async function wymagajRoli(...role: RolaPanelu[]): Promise<Sesja> {
  const s = await pobierzSesje();
  if (!s) redirect("/logowanie");
  if (!role.includes(s.rola)) redirect(s.rola === "instalator" ? "/instalator" : "/panel");
  if (s.ustaw2fa) redirect("/konto/2fa"); // nadzór i admin muszą mieć 2FA
  if (!(await sesjaWazna(s))) redirect("/logowanie?nieaktywne=1");
  return s;
}
