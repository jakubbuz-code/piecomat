import type { Produkt, TakNie } from "@/lib/typy";

export type SP = Record<string, string | string[] | undefined>;

export const param = (sp: SP, k: string): string => (Array.isArray(sp[k]) ? sp[k]![0] : (sp[k] as string | undefined)) ?? "";

export function liczbaZParametru(sp: SP, k: string): number | null {
  const n = parseFloat(param(sp, k).replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : null;
}

export const tnTekst = (v: TakNie): string => (v === "tak" ? "tak" : v === "nie" ? "nie" : "do weryfikacji");

export const etykietaPoziomu: Record<string, string> = {
  musi: "wymagane",
  powinno: "zalecane",
  nie_dotyczy: "nie dotyczy",
  do_weryfikacji: "do weryfikacji",
};

const liczbaAtr = (v: unknown): number | null => (typeof v === "number" ? v : null);

/** Sprawność lub SCOP do sortowania (dla pomp SCOP 55°C, dla kotłów sprawność %). */
export const miaraSprawnosci = (p: Produkt): number | null => liczbaAtr(p.atrybuty.scop55) ?? liczbaAtr(p.atrybuty.sprawnosc);

export const wymagaBufora = (p: Produkt): boolean => p.atrybuty.bufor === "tak" || p.atrybuty.bufor === true;
export const wymagaWkladu = (p: Produkt): boolean => p.wymogiKominowe.some((w) => w.klucz === "wklad" && w.poziom === "musi");
