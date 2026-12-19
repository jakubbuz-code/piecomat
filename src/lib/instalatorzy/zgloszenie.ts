import { z } from "zod";
import { normalizujNip, poprawnyNip } from "./nip";

/** Walidacja zgłoszenia firmy z formularza /dla-instalatorow/rejestracja (pliki sprawdzane osobno, po sygnaturze). */
export const MAKS_CERTYFIKATOW = 5;

const tekst = (min: number, max: number, komunikat: string) => z.string().trim().min(min, komunikat).max(max, "Za długi tekst.");
const data = z.string().trim().refine((v) => v === "" || (/^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v))), "Niepoprawna data.");

export function schematZgloszenia(o: { wojewodztwa: readonly string[]; kategorie: readonly string[] }) {
  return z.object({
    nip: z.string().transform(normalizujNip).refine(poprawnyNip, "Niepoprawny NIP (sprawdź cyfry)."),
    firma: tekst(2, 200, "Podaj nazwę firmy."),
    adres: tekst(5, 300, "Podaj adres siedziby."),
    wojewodztwa: z.array(z.enum(o.wojewodztwa as [string, ...string[]])).min(1, "Wybierz co najmniej jedno województwo.").max(16),
    powiaty: z.string().trim().max(500, "Za długa lista powiatów."),
    kategorie: z.array(z.enum(o.kategorie as [string, ...string[]])).min(1, "Wybierz co najmniej jedną kategorię urządzeń.").max(50),
    certyfikaty: z.array(z.object({ nazwa: tekst(2, 200, "Podaj nazwę uprawnienia."), wazneDo: data })).max(MAKS_CERTYFIKATOW, `Maksymalnie ${MAKS_CERTYFIKATOW} uprawnień.`),
    ocWazneDo: data.refine((v) => v !== "", "Podaj datę ważności polisy OC."),
    osoba: tekst(3, 120, "Podaj imię i nazwisko osoby kontaktowej."),
    telefon: z.string().transform((v) => v.replace(/[\s\-().]/g, "").replace(/^(\+48|0048)/, "")).refine((v) => /^[1-9]\d{8}$/.test(v), "Podaj polski numer telefonu (9 cyfr)."),
    email: z.string().trim().toLowerCase().max(120).pipe(z.email("Podaj poprawny adres e-mail.")),
    odbior: z.enum(["email", "webhook", "crm"]),
    umowa: z.literal("tak", { error: "Zaakceptuj umowę z Piecomatem." }),
  });
}
export type DaneZgloszenia = z.infer<ReturnType<typeof schematZgloszenia>>;

/** Pola z FormData → obiekt do walidacji. Puste wiersze certyfikatów (bez nazwy, daty i pliku) pomijamy. */
export function poleZgloszenia(f: { get(k: string): unknown; getAll(k: string): unknown[] }, maPlikCertyfikatu: (i: number) => boolean) {
  const s = (k: string) => (typeof f.get(k) === "string" ? (f.get(k) as string) : "");
  const lista = (k: string) => f.getAll(k).map((v) => (typeof v === "string" ? v : ""));
  const nazwy = lista("certNazwa"), daty = lista("certData");
  const certyfikaty = nazwy.map((nazwa, i) => ({ nazwa, wazneDo: daty[i] ?? "", i })).filter((c) => c.nazwa.trim() || c.wazneDo || maPlikCertyfikatu(c.i));
  return {
    nip: s("nip"), firma: s("firma"), adres: s("adres"), wojewodztwa: lista("wojewodztwo"), powiaty: s("powiaty"), kategorie: lista("kategoria"),
    certyfikaty: certyfikaty.map(({ nazwa, wazneDo }) => ({ nazwa, wazneDo })), indeksyCertyfikatow: certyfikaty.map((c) => c.i),
    ocWazneDo: s("ocData"), osoba: s("osoba"), telefon: s("telefon"), email: s("email"), odbior: s("odbior") || "email", umowa: s("umowa"),
  };
}
