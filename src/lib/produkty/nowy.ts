import { z } from "zod";

/** Slug z nazwy producenta i modelu (polskie znaki → łacińskie). */
export const slugProduktu = (producent: string, model: string) =>
  `${producent}-${model}`.toLowerCase().replace(/ł/g, "l").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

export const RODZAJE_OSPRZETU = ["zasobnik", "bufor", "naczynie", "pompa", "zawor", "zabezpieczenie", "sterownik", "czujnik", "armatura", "komin", "grzejnik", "rura"] as const;

/**
 * Nowy produkt z panelu: tylko producent, model, kategoria (i dla osprzętu: rodzaj, klasa, opcjonalnie pojemność i jednostka).
 * Parametry, ceny i wymagania uzupełnia się potem w edycji – do tego czasu „do weryfikacji”.
 */
export const schematNowegoProduktu = z.object({
  producent: z.string().trim().min(2, "Podaj producenta.").max(80),
  model: z.string().trim().min(1, "Podaj model.").max(120),
  kategoria: z.string().trim().min(1, "Wybierz kategorię."),
  osprzet: z.boolean(),
  rodzaj: z.string().trim(),
  klasa: z.enum(["", "BUDZET", "SREDNIA", "PREMIUM"]),
  pojemnoscL: z.string().trim().refine((v) => v === "" || (Number.isFinite(Number(v.replace(",", "."))) && Number(v.replace(",", ".")) > 0), "Pojemność: liczba dodatnia albo puste."),
  jednostka: z.string().trim().max(10),
}).superRefine((d, ctx) => {
  if (d.osprzet && !(RODZAJE_OSPRZETU as readonly string[]).includes(d.rodzaj)) ctx.addIssue({ code: "custom", path: ["rodzaj"], message: "Wybierz rodzaj osprzętu." });
  if (d.osprzet && !d.klasa) ctx.addIssue({ code: "custom", path: ["klasa"], message: "Osprzęt wymaga klasy (budżet / średnia / premium)." });
}).transform((d) => ({
  producent: d.producent, model: d.model, kategoria: d.kategoria, osprzet: d.osprzet, klasa: d.klasa || null,
  atrybuty: d.osprzet ? { rodzaj: d.rodzaj, pojemnoscL: d.pojemnoscL ? Number(d.pojemnoscL.replace(",", ".")) : null, jednostka: d.jednostka || "szt." } : null,
}));
