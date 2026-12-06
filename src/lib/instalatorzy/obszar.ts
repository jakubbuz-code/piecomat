import { z } from "zod";
import { koniecDniaWarszawa } from "@/lib/czas";
import { polnocWarszawy } from "@/lib/strefaCzasowa";

/** Panel instalatora: obszar, kategorie, dane kontaktowe, certyfikaty (sekcja 11) – walidacja bez bazy. */

const POWIAT = /^[\p{L} .-]{2,60}$/u;
export const normalizuj = (p: string) => p.trim().replace(/\s+/g, " ").toLocaleLowerCase("pl");

/** Powiaty z pola tekstowego (przecinki lub nowe linie); pusta lista = całe województwo. */
export function parsujPowiaty(tekst: string): { ok: true; powiaty: string[] } | { ok: false; blad: string } {
  const lista = [...new Set(tekst.split(/[,\n;]/).map(normalizuj).filter(Boolean))];
  const zle = lista.find((p) => !POWIAT.test(p));
  if (zle) return { ok: false, blad: `Niepoprawna nazwa powiatu: „${zle}” (litery, spacje, kropki i myślniki).` };
  if (lista.length > 100) return { ok: false, blad: "Maksymalnie 100 powiatów w województwie." };
  return { ok: true, powiaty: lista };
}

export interface DaneObszaru { obszary: { wojewodztwoId: string; powiaty: string[] }[]; kategorie: string[] }

export function obszarZFormularza(f: FormData, dozwolone: { wojewodztwa: string[]; kategorie: string[] }): { ok: true; dane: DaneObszaru } | { ok: false; blad: string } {
  const woj = [...new Set(f.getAll("wojewodztwo").map(String))];
  const kat = [...new Set(f.getAll("kategoria").map(String))];
  if (!woj.length) return { ok: false, blad: "Wybierz co najmniej jedno województwo." };
  if (!kat.length) return { ok: false, blad: "Wybierz co najmniej jedną kategorię urządzeń." };
  if (woj.some((w) => !dozwolone.wojewodztwa.includes(w))) return { ok: false, blad: "Nieznane województwo." };
  if (kat.some((k) => !dozwolone.kategorie.includes(k))) return { ok: false, blad: "Nieznana kategoria." };
  const obszary: DaneObszaru["obszary"] = [];
  for (const w of woj) {
    const p = parsujPowiaty(String(f.get(`powiaty_${w}`) ?? ""));
    if (!p.ok) return p;
    obszary.push({ wojewodztwoId: w, powiaty: p.powiaty });
  }
  return { ok: true, dane: { obszary, kategorie: kat } };
}

export const schematKontaktu = z.object({
  osobaKontaktowa: z.string().trim().min(2, "Podaj osobę kontaktową.").max(120),
  telefon: z.string().trim().regex(/^\+?[0-9 ()-]{9,20}$/, "Podaj poprawny numer telefonu."),
  email: z.email("Podaj poprawny adres e-mail.").max(120),
  adres: z.string().trim().max(300).optional().transform((v) => v || null),
});

export const schematCertyfikatu = z.object({
  rodzaj: z.enum(["uprawnienie", "oc"], { message: "Wybierz rodzaj dokumentu." }),
  nazwa: z.string().trim().min(2, "Podaj nazwę dokumentu.").max(200),
  // Ważny do końca podanego dnia w czasie polskim (z uwzględnieniem czasu letniego).
  wazneDo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Podaj datę ważności.").refine((v) => polnocWarszawy(v) != null, "Nieprawidłowa data ważności.").transform((v) => koniecDniaWarszawa(v)),
});

/**
 * Próg przypomnienia przed wygaśnięciem (dni). Wartość robocza interfejsu (jak w makiecie), do potwierdzenia przez właściciela.
 */
export const DNI_PRZYPOMNIENIA = 30;

export type StanCertyfikatu = "wazny" | "wygasa" | "wygasl" | "bez_daty";

export function stanCertyfikatu(wazneDo: Date | null, teraz = new Date()): { stan: StanCertyfikatu; dni: number | null } {
  if (!wazneDo) return { stan: "bez_daty", dni: null };
  const dni = Math.ceil((wazneDo.getTime() - teraz.getTime()) / 86_400_000);
  return { stan: dni < 0 ? "wygasl" : dni < DNI_PRZYPOMNIENIA ? "wygasa" : "wazny", dni };
}
