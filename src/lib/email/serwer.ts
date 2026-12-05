import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { bezpiecznyTemat, maskujTokeny, type TrescEmaila } from "./szablony";

/**
 * Wysyłka e-maili. Dostawca niewybrany (sekcja 20) → atrapa: wiadomość trafia tylko do skrzynki nadawczej
 * (tabela WiadomoscEmail, podgląd w /panel/emaile). W bazie zapisujemy treść z zamaskowanymi tokenami w linkach. Docelowo: EMAIL_DOSTAWCA=smtp + SMTP_* (niezaimplementowane).
 */
export interface Wiadomosc extends TrescEmaila {
  do: string;
  zalaczniki?: { nazwa: string; sciezka: string | null; uwaga?: string }[];
  zapytanieId?: string | null;
  instalatorId?: string | null;
}

export interface DostawcaEmail {
  nazwa: string;
  wyslij(w: Wiadomosc): Promise<{ ok: boolean; status: "ATRAPA" | "WYSLANO" | "BLAD"; odpowiedz: string }>;
}

export const atrapaEmail: DostawcaEmail = {
  nazwa: "atrapa",
  wyslij: async () => ({ ok: true, status: "ATRAPA", odpowiedz: "nie wysłano – dostawca e-mail niewybrany (atrapa)" }),
};

export function dostawcaEmail(env: Record<string, string | undefined> = process.env): DostawcaEmail {
  // Jedyny dostępny dostawca to atrapa. Po wyborze dostawcy dodać adapter SMTP/API implementujący DostawcaEmail.
  if (env.EMAIL_DOSTAWCA && env.EMAIL_DOSTAWCA !== "atrapa") console.warn(`EMAIL_DOSTAWCA=${env.EMAIL_DOSTAWCA}: brak adaptera, używam atrapy.`);
  return atrapaEmail;
}

const poprawnyAdres = (a: string) => /^[^@\s<>"]+@[^@\s<>"]+\.[^@\s<>"]+$/.test(a);

/** Wysyła (atrapa: zapisuje) e-mail i zwraca id wpisu w skrzynce nadawczej. Błędy nie przerywają procesu biznesowego. */
export async function wyslijEmail(w: Wiadomosc, dostawca: DostawcaEmail = dostawcaEmail()): Promise<{ ok: boolean; id: string | null; odpowiedz: string }> {
  const adres = w.do.trim().toLowerCase();
  if (!poprawnyAdres(adres)) return { ok: false, id: null, odpowiedz: "niepoprawny adres odbiorcy" };
  let wynik: Awaited<ReturnType<DostawcaEmail["wyslij"]>>;
  try {
    wynik = await dostawca.wyslij({ ...w, do: adres, temat: bezpiecznyTemat(w.temat) });
  } catch (e) {
    wynik = { ok: false, status: "BLAD", odpowiedz: e instanceof Error ? e.message.slice(0, 300) : "błąd dostawcy" };
  }
  // Tokeny z linków (aktywacja, zdjęcia) dostaje tylko dostawca wysyłki; w bazie – wersja zamaskowana.
  const zapis = await db().wiadomoscEmail.create({
    data: {
      do: adres, temat: bezpiecznyTemat(w.temat), tresc: maskujTokeny(w.tekst), szablon: w.szablon, dostawca: dostawca.nazwa, status: wynik.status,
      odpowiedz: wynik.odpowiedz, zalaczniki: (w.zalaczniki ?? undefined) as Prisma.InputJsonValue | undefined,
      zapytanieId: w.zapytanieId ?? null, instalatorId: w.instalatorId ?? null,
    },
  });
  return { ok: wynik.ok, id: zapis.id, odpowiedz: wynik.odpowiedz };
}

/** Adres strony do linków w e-mailach. */
export const adresStrony = () => (process.env.ADRES_STRONY || "http://localhost:3000").replace(/\/+$/, "");
