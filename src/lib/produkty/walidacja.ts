import { z } from "zod";

const liczbaOpc = z.string().trim().transform((v, ctx) => {
  if (v === "") return null;
  const n = Number(v.replace(",", "."));
  if (!Number.isFinite(n) || n < 0) { ctx.addIssue({ code: "custom", message: "Podaj liczbę nieujemną albo zostaw puste." }); return z.NEVER; }
  return n;
});
const url = z.string().trim().refine((v) => v === "" || /^https?:\/\/\S+$/.test(v), "Adres musi zaczynać się od http:// lub https://").transform((v) => v || null);
const tn = z.enum(["TAK", "NIE", "NIEZNANE"]);

export const schematWymogu = z.object({
  klucz: z.string(),
  wartosc: z.string().trim().max(200).transform((v) => v || null),
  poziom: z.enum(["MUSI", "POWINNO", "NIE_DOTYCZY", "DO_WERYFIKACJI"]),
  sourceUrl: url,
  strona: liczbaOpc,
  data: z.string().trim().transform((v) => (v ? new Date(v) : null)),
});

export const schematProduktu = z.object({
  klasa: z.enum(["", "BUDZET", "SREDNIA", "PREMIUM"]).transform((v) => v || null),
  moc: liczbaOpc,
  mocMin: liczbaOpc,
  mocMax: liczbaOpc,
  gwarancja: liczbaOpc,
  wymaganiaGwarancji: z.string().trim().max(500).transform((v) => v || null),
  listaZum: tn,
  ekoprojekt: tn,
  wymaga3Faz: tn,
  opis: z.string().trim().max(5000).transform((v) => v || null),
  zalety: z.string().transform((v) => v.split("\n").map((x) => x.trim()).filter(Boolean)),
  wady: z.string().transform((v) => v.split("\n").map((x) => x.trim()).filter(Boolean)),
  sourceUrl: url,
  cena: liczbaOpc,
  zrodloCeny: z.string().trim().max(120),
}).superRefine((d, ctx) => {
  if (d.mocMin != null && d.mocMax != null && d.mocMin > d.mocMax) ctx.addIssue({ code: "custom", path: ["mocMin"], message: "Moc minimalna większa od maksymalnej." });
  if (d.cena != null && !d.zrodloCeny) ctx.addIssue({ code: "custom", path: ["zrodloCeny"], message: "Podaj źródło ceny (hurtownia, rynkowa +5%, ręczna)." });
});

/** Warunki zatwierdzenia przez nadzór (zasada 2: każda wartość ma źródło). */
export function brakiDoZatwierdzenia(p: {
  sourceUrl: string | null;
  wymagania: { klucz: string; poziom: string; wartosc: string | null; sourceUrl: string | null; stronaDokumentu: number | null }[];
}): string[] {
  const braki: string[] = [];
  if (!p.sourceUrl) braki.push("Brak source_url karty technicznej produktu.");
  for (const w of p.wymagania) {
    if (w.poziom === "DO_WERYFIKACJI") braki.push(`Wymóg „${w.klucz}”: poziom do weryfikacji.`);
    if ((w.poziom === "MUSI" || w.poziom === "POWINNO") && (!w.sourceUrl || w.stronaDokumentu == null)) braki.push(`Wymóg „${w.klucz}”: brak źródła lub numeru strony dokumentu.`);
    if ((w.poziom === "MUSI" || w.poziom === "POWINNO") && !w.wartosc) braki.push(`Wymóg „${w.klucz}”: brak wartości.`);
  }
  return braki;
}
