import { z } from "zod";
import { kategorie } from "@/lib/demo/katalog";

/** Walidacja formularza kategorii oferty dodatkowej (panel nadzoru). */

const SLUGI = new Set(kategorie.map((k) => k.slug));

export function sprawdzAdresKanalu(kanal: "email" | "webhook", adres: string | null): string | null {
  if (!adres) return null;
  if (kanal === "email") return z.email().safeParse(adres).success ? null : "Niepoprawny adres e-mail partnera.";
  let u: URL;
  try { u = new URL(adres); } catch { return "Niepoprawny adres webhooka."; }
  if (u.protocol !== "https:") return "Webhook partnera musi używać https://.";
  if (u.username || u.password) return "Adres webhooka nie może zawierać loginu ani hasła.";
  return null;
}

export const schematOferty = z.object({
  slug: z.string().trim().regex(/^[a-z0-9-]{2,60}$/, "Identyfikator: małe litery, cyfry i myślniki (2–60 znaków)."),
  nazwa: z.string().trim().min(2, "Podaj nazwę.").max(120),
  opis: z.string().trim().max(300).transform((v) => v || null),
  partner: z.string().trim().max(160).transform((v) => v || null),
  kanal: z.enum(["email", "webhook"], { error: "Wybierz sposób przekazania." }),
  adres: z.string().trim().max(500).transform((v) => v || null),
  pokazPrzyKategoriach: z.array(z.string()).refine((l) => l.every((k) => SLUGI.has(k)), "Nieznana kategoria."),
  pokazGdyBrakOcieplenia: z.boolean(),
  aktywna: z.boolean(),
  kolejnosc: z.coerce.number().int().min(0).max(999),
}).superRefine((d, ctx) => {
  const b = sprawdzAdresKanalu(d.kanal, d.adres);
  if (b) ctx.addIssue({ code: "custom", message: b, path: ["adres"] });
  if (d.aktywna && !d.adres) ctx.addIssue({ code: "custom", message: "Aktywna oferta wymaga adresu partnera (e-mail albo webhook).", path: ["adres"] });
  if (d.aktywna && !d.partner) ctx.addIssue({ code: "custom", message: "Aktywna oferta wymaga nazwy partnera.", path: ["partner"] });
});

export const ofertaZFormularza = (f: FormData) => schematOferty.safeParse({
  slug: String(f.get("slug") ?? ""), nazwa: String(f.get("nazwa") ?? ""), opis: String(f.get("opis") ?? ""), partner: String(f.get("partner") ?? ""),
  kanal: String(f.get("kanal") ?? ""), adres: String(f.get("adres") ?? ""), pokazPrzyKategoriach: f.getAll("pokazPrzyKategoriach").map(String),
  pokazGdyBrakOcieplenia: f.get("pokazGdyBrakOcieplenia") === "on", aktywna: f.get("aktywna") === "on", kolejnosc: String(f.get("kolejnosc") ?? "0") || "0",
});
