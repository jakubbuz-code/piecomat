"use server";

import { randomInt } from "node:crypto";
import { redirect } from "next/navigation";
import { z } from "zod";

export interface StanZapytania {
  bledy?: Partial<Record<"imie" | "telefon" | "email" | "kod" | "termin" | "zgodaTelefon" | "zgodaInstalatorzy", string>>;
  wartosci?: Record<string, string>;
}

const telefon = z.string().transform((v) => v.replace(/[\s\-().]/g, "").replace(/^(\+48|0048)/, "")).refine((v) => /^[1-9]\d{8}$/.test(v), "Podaj polski numer telefonu (9 cyfr, opcjonalnie z +48).");

const schemat = z.object({
  imie: z.string().trim().min(2, "Podaj imię.").max(80),
  telefon,
  email: z.string().trim().max(120).refine((v) => v === "" || z.email().safeParse(v).success, "Adres e-mail wygląda na niepoprawny."),
  kod: z.string().trim().regex(/^\d{2}-\d{3}$/, "Kod w formacie 00-000."),
  termin: z.enum(["pilne", "w_sezonie", "do_3_miesiecy", "do_6_miesiecy", "nie_wiem"], { error: "Wybierz termin." }),
  zgodaTelefon: z.literal("tak", { error: "Zgoda na kontakt telefoniczny jest wymagana, aby wysłać zapytanie." }),
  zgodaInstalatorzy: z.literal("tak", { error: "Zgoda na przekazanie zapytania instalatorom jest wymagana." }),
});

const tekst = (f: FormData, k: string) => { const v = f.get(k); return typeof v === "string" ? v : ""; };

export async function wyslijZapytanie(_: StanZapytania | undefined, f: FormData): Promise<StanZapytania | undefined> {
  // Honeypot: boty wypełniają ukryte pole. Udajemy sukces, nic nie zapisujemy.
  if (tekst(f, "strona") !== "") redirect(`/zapytanie/dziekujemy?numer=PCM-DEMO-${randomInt(1000, 10000)}`);

  const wartosci: Record<string, string> = { imie: tekst(f, "imie"), telefon: tekst(f, "telefon"), email: tekst(f, "email"), kod: tekst(f, "kod"), termin: tekst(f, "termin") };
  const wynik = schemat.safeParse({ ...wartosci, zgodaTelefon: tekst(f, "zgodaTelefon"), zgodaInstalatorzy: tekst(f, "zgodaInstalatorzy") });
  if (!wynik.success) {
    const bledy: NonNullable<StanZapytania["bledy"]> = {};
    for (const i of wynik.error.issues) {
      const k = String(i.path[0]) as keyof NonNullable<StanZapytania["bledy"]>;
      bledy[k] ??= i.message;
    }
    return { bledy, wartosci };
  }
  // Tryb demo: nic nie zapisujemy (zapis, deduplikacja, przydział i dostarczenie w fazie B).
  redirect(`/zapytanie/dziekujemy?numer=PCM-DEMO-${randomInt(1000, 10000)}`);
}
