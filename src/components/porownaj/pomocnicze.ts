export type SP = Record<string, string | string[] | undefined>;

export const param = (sp: SP, k: string): string => (Array.isArray(sp[k]) ? sp[k]![0] : (sp[k] as string | undefined)) ?? "";

export function liczbaZParametru(sp: SP, k: string): number | null {
  const n = parseFloat(param(sp, k).replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : null;
}
