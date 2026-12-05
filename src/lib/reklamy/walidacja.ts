import { z } from "zod";
import { kategorie } from "@/lib/demo/katalog";
import { wojewodztwa } from "@/lib/demo/regiony";
import { naGrosze, poprawnyNip } from "@/lib/portfel/ustawienia";
import { poczatekDniaPolskiego } from "@/lib/portfel/faktury";
import { czySlot } from "./sloty";

/** Walidacja formularza kampanii (panel nadzoru). Cena pusta = do ustalenia (null) – nie podstawiamy żadnej kwoty. */

const SLUGI = new Set(kategorie.map((k) => k.slug));
const WOJ = new Set<string>(wojewodztwa.map((w) => w.nazwa));

/** Link docelowy reklamy: tylko https, bez loginu i hasła w adresie. */
export function sprawdzLink(s: string): string | null {
  let u: URL;
  try { u = new URL(s); } catch { return "Niepoprawny adres URL."; }
  if (u.protocol !== "https:") return "Link musi zaczynać się od https://.";
  if (u.username || u.password) return "Link nie może zawierać loginu ani hasła.";
  if (s.length > 500) return "Link: maks. 500 znaków.";
  return null;
}

const tekst = (min: number, max: number, nazwa: string) => z.string().trim().min(min, `${nazwa}: wymagane.`).max(max, `${nazwa}: maks. ${max} znaków.`);
const opcjonalny = (max: number, nazwa: string) => z.string().trim().max(max, `${nazwa}: maks. ${max} znaków.`).transform((v) => v || null);
const dzien = (nazwa: string) => z.string().regex(/^\d{4}-\d{2}-\d{2}$/, `${nazwa}: wybierz datę.`);

export const schematKampanii = z.object({
  nazwa: tekst(3, 120, "Nazwa kampanii"),
  reklamodawca: tekst(2, 160, "Reklamodawca"),
  reklamodawcaNip: z.string().trim().transform((v) => v.replace(/[\s-]/g, "")).refine((v) => v === "" || poprawnyNip(v), "NIP reklamodawcy jest niepoprawny.").transform((v) => v || null),
  reklamodawcaAdres: opcjonalny(300, "Adres reklamodawcy"),
  reklamodawcaEmail: z.string().trim().max(160).refine((v) => v === "" || z.email().safeParse(v).success, "E-mail reklamodawcy jest niepoprawny.").transform((v) => v || null),
  slot: z.string().refine(czySlot, "Wybierz slot."),
  kategorie: z.array(z.string()).refine((l) => l.every((k) => SLUGI.has(k)), "Nieznana kategoria."),
  wojewodztwa: z.array(z.string()).refine((l) => l.every((w) => WOJ.has(w)), "Nieznane województwo."),
  od: dzien("Data od"),
  do: dzien("Data do"),
  tytul: tekst(3, 80, "Tytuł"),
  tekst: opcjonalny(240, "Tekst"),
  link: z.string().trim().superRefine((v, ctx) => { const b = sprawdzLink(v); if (b) ctx.addIssue({ code: "custom", message: b }); }),
  tekstAlternatywny: opcjonalny(160, "Tekst alternatywny"),
  limitWyswietlen: z.string().trim().refine((v) => v === "" || /^\d{1,9}$/.test(v) && Number(v) > 0, "Limit wyświetleń: liczba całkowita większa od zera albo puste.").transform((v) => (v === "" ? null : Number(v))),
  cena: z.string().trim().refine((v) => { const g = naGrosze(v); return g === null || (Number.isSafeInteger(g) && g > 0); }, "Cena: kwota większa od zera (np. 1200,00) albo puste pole (do ustalenia).").transform((v) => naGrosze(v)),
}).refine((d) => d.od <= d.do, { message: "Data „do” nie może być wcześniejsza niż „od”.", path: ["do"] });

export type DaneKampanii = z.infer<typeof schematKampanii>;

export function kampaniaZFormularza(f: FormData) {
  const t = (k: string) => String(f.get(k) ?? "");
  return schematKampanii.safeParse({
    nazwa: t("nazwa"), reklamodawca: t("reklamodawca"), reklamodawcaNip: t("reklamodawcaNip"), reklamodawcaAdres: t("reklamodawcaAdres"),
    reklamodawcaEmail: t("reklamodawcaEmail"), slot: t("slot"), kategorie: f.getAll("kategorie").map(String), wojewodztwa: f.getAll("wojewodztwa").map(String),
    od: t("od"), do: t("do"), tytul: t("tytul"), tekst: t("tekst"), link: t("link"), tekstAlternatywny: t("tekstAlternatywny"),
    limitWyswietlen: t("limitWyswietlen"), cena: t("cena"),
  });
}

/** Granice dni kampanii w strefie Europe/Warsaw: od = północ dnia „od”, do = ostatnia sekunda dnia „do” (czasu polskiego). */
export function zakresKampanii(od: string, do_: string) {
  const nastepny = new Date(Date.parse(`${do_}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  return { od: poczatekDniaPolskiego(od), do: new Date(poczatekDniaPolskiego(nastepny).getTime() - 1000) };
}
