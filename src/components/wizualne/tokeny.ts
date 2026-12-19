/**
 * Tokeny kolorów w TypeScript – dla wykresów (recharts, SVG) i PDF, gdzie klasy Tailwinda nie działają.
 * Muszą być zgodne z @theme w src/app/globals.css (pilnuje tego tokeny.test.ts).
 */
export const kolory = {
  atrament: "#141A26",
  papier: "#F6F4EF",
  karta: "#FFFFFF",
  linia: "#E2DED5",
  tekst2: "#4A5263",
  ramkaPola: "#857F74",
  zar: "#C2410C",
  zarCiemny: "#9A3412",
  plomien: "#F97316",
  dotacja: "#15803D",
  weryfikacja: "#B45309",
  weryfikacjaTekst: "#92400E",
  weryfikacjaTlo: "#FEF3C7",
} as const;

export type KluczTechnologiiWizualnej = "pompa" | "gaz" | "pellet" | "drewno" | "klima" | "prad" | "obecne";

/** Kolory technologii – jeden system: wykres kosztów, pasmo mocy, znaczniki na kartach. Pomarańcz celowo nie występuje. */
export const koloryTechnologii: Record<KluczTechnologiiWizualnej, string> = {
  pompa: "#2B6CB0",
  gaz: "#64748B",
  pellet: "#B7791F",
  drewno: "#7B341E",
  klima: "#0F766E",
  prad: "#6B46C1",
  obecne: "#27272A",
};

export const nazwyTechnologii: Record<KluczTechnologiiWizualnej, string> = {
  pompa: "Pompa ciepła",
  gaz: "Kocioł gazowy",
  pellet: "Kocioł na pellet",
  drewno: "Kocioł na drewno",
  klima: "Klimatyzacja z grzaniem",
  prad: "Ogrzewanie elektryczne",
  obecne: "Obecne ogrzewanie",
};

/** Klucz technologii wizualnej z typowych sług kategorii (np. „pompa-ciepla-powietrze-woda”, „kociol-pellet”). */
export function technologiaZKategorii(kategoria: string | null | undefined): KluczTechnologiiWizualnej | null {
  const k = (kategoria ?? "").toLowerCase();
  if (!k) return null;
  if (k.includes("pomp")) return "pompa";
  if (k.includes("klim")) return "klima";
  if (k.includes("pellet")) return "pellet";
  if (k.includes("drew") || k.includes("zgazow")) return "drewno";
  if (k.includes("gaz")) return "gaz";
  if (k.includes("prad") || k.includes("elektr")) return "prad";
  return null;
}

/** Współczynnik kontrastu WCAG 2.x między dwoma kolorami #RRGGBB. */
export function kontrast(a: string, b: string): number {
  const lum = (h: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [lum(a), lum(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
