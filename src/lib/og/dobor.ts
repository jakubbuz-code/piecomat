/** Zakres mocy do obrazka podglądu wyniku doboru („ok. X–Y kW”). Tylko rozsądne liczby całkowite – inaczej obrazek ogólny. */
export function zakresDoObrazka(od: string | null | undefined, do_: string | null | undefined): [number, number] | null {
  if (!od || !do_ || !/^\d{1,3}$/.test(od) || !/^\d{1,3}$/.test(do_)) return null;
  const a = Number(od);
  const b = Number(do_);
  if (a < 1 || b > 200 || a > b) return null;
  return [a, b];
}

export function adresObrazkaDoboru(zakres: readonly [number, number] | null): string {
  return zakres ? `/og/dobor?od=${zakres[0]}&do=${zakres[1]}` : "/og/dobor";
}
