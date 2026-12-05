"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { bazaDostepna, db } from "@/lib/db";
import { adresKlienta } from "@/lib/ip";
import { wyslijEmail } from "@/lib/email/serwer";
import { lokalizacjaZKodu } from "@/lib/demo/regiony";
import { zglosOferte } from "@/lib/oferty/baza";
import { atrapaWebhookaPartnera } from "@/lib/oferty/kanaly";

export type StanOferty = { ok?: string; blad?: string; bledy?: Record<string, string> } | undefined;

const schemat = z.object({
  slug: z.string().regex(/^[a-z0-9-]{2,60}$/),
  imie: z.string().trim().min(2, "Podaj imię.").max(80),
  telefon: z.string().transform((v) => v.replace(/[\s\-().]/g, "").replace(/^(\+48|0048)/, "")).refine((v) => /^[1-9]\d{8}$/.test(v), "Podaj polski numer telefonu (9 cyfr)."),
  email: z.string().trim().max(120).refine((v) => v === "" || z.email().safeParse(v).success, "Adres e-mail wygląda na niepoprawny."),
  kod: z.string().trim().refine((v) => v === "" || /^\d{2}-\d{3}$/.test(v), "Kod w formacie 00-000."),
  kategoria: z.string().max(60),
  zgoda: z.literal("tak", { error: "Bez zgody nie możemy przekazać danych partnerowi." }),
});

/** Formularz oferty dodatkowej pod wynikiem doboru. Dane trafiają do partnera tylko po zaznaczeniu osobnej zgody. */
export async function zglosOferteKlienta(_: StanOferty, f: FormData): Promise<StanOferty> {
  if (String(f.get("strona") ?? "") !== "") return { ok: "Dziękujemy. Partner skontaktuje się z Tobą." }; // honeypot
  const t = (k: string) => String(f.get(k) ?? "");
  const w = schemat.safeParse({ slug: t("slug"), imie: t("imie"), telefon: t("telefon"), email: t("email"), kod: t("kod"), kategoria: t("kategoria"), zgoda: t("zgoda") });
  if (!w.success) {
    const bledy: Record<string, string> = {};
    for (const i of w.error.issues) bledy[String(i.path[0])] ??= i.message;
    return { bledy };
  }
  if (!bazaDostepna()) return { blad: "Usługa chwilowo niedostępna." };
  const lok = w.data.kod ? lokalizacjaZKodu(w.data.kod) : null;
  const r = await zglosOferte(db(), {
    slug: w.data.slug, imie: w.data.imie, telefon: w.data.telefon, email: w.data.email || null, kodPocztowy: w.data.kod || null,
    kontekst: { kategoriaDoboru: w.data.kategoria || null, wojewodztwo: lok?.wojewodztwo ?? null }, ip: adresKlienta(await headers()),
  }, {
    webhook: atrapaWebhookaPartnera,
    email: async (m) => wyslijEmail({ do: m.do, temat: m.temat, tekst: m.tekst, szablon: "oferta-partner" }),
  });
  if (!r.ok) return { blad: r.blad };
  return { ok: "Dziękujemy. Przekazaliśmy zgłoszenie partnerowi – skontaktuje się z Tobą w sprawie oferty." };
}
