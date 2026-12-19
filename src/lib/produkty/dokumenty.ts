import { z } from "zod";

/** Dokumenty producenta, grafiki i licencje (sekcje 5, 5b). Wartości tylko ze źródła – adres https, data, notatka o zgodzie. */
const adres = z.string().trim().max(500).refine((v) => /^https:\/\/[^\s]+$/.test(v), "Adres musi zaczynać się od https://");
const dataOpc = z.string().trim().refine((v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v), "Data w formacie RRRR-MM-DD.").transform((v) => (v ? new Date(`${v}T00:00:00Z`) : null));

export const RODZAJE_DOKUMENTOW = { karta_techniczna: "Karta techniczna", dtr: "DTR / instrukcja montażu", schemat: "Schemat hydrauliczny", deklaracja: "Deklaracja" } as const;
export const LICENCJE = { ZIELONY: "zielony – można publikować", ZOLTY: "żółty – z ograniczeniami / czeka na zgodę", CZERWONY: "czerwony – nie publikować" } as const;

export const schematDokumentu = z.object({
  rodzaj: z.enum(Object.keys(RODZAJE_DOKUMENTOW) as [keyof typeof RODZAJE_DOKUMENTOW, ...(keyof typeof RODZAJE_DOKUMENTOW)[]], { error: "Wybierz rodzaj dokumentu." }),
  nazwa: z.string().trim().min(2, "Podaj nazwę dokumentu.").max(200),
  url: adres,
  data: dataOpc,
});

export const schematGrafiki = z.object({
  url: adres,
  wlasciciel: z.string().trim().max(120).transform((v) => v || null),
  notatka: z.string().trim().max(500).transform((v) => v || null),
});

export const schematLicencji = z.object({
  licencja: z.enum(["ZIELONY", "ZOLTY", "CZERWONY"]),
  notatka: z.string().trim().max(500).transform((v) => v || null),
}).refine((d) => d.licencja !== "ZIELONY" || !!d.notatka, { message: "Zielony status wymaga notatki o zgodzie (kto, kiedy, zakres).", path: ["notatka"] });

export const schematProducenta = z.object({
  strona: z.string().trim().max(200).refine((v) => v === "" || /^https?:\/\/\S+$/.test(v), "Adres strony: http(s)://…").transform((v) => v || null),
  licencjaZdjec: z.enum(["ZIELONY", "ZOLTY", "CZERWONY"]),
  licencjaSchematow: z.enum(["ZIELONY", "ZOLTY", "CZERWONY"]),
  notatkaZgody: z.string().trim().max(1000).transform((v) => v || null),
}).refine((d) => (d.licencjaZdjec !== "ZIELONY" && d.licencjaSchematow !== "ZIELONY") || !!d.notatkaZgody, { message: "Zielony status wymaga notatki o zgodzie producenta.", path: ["notatkaZgody"] });
