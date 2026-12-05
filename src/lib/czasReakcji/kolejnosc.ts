/** Wybór kolejnego instalatora po wygaśnięciu albo odrzuceniu zapytania (moduł 15a). */
export function wybierzNastepnego(kolejka: string[], poprzedni: string[], przekazania: number, maksPrzekazan: number): string | null {
  if (przekazania >= maksPrzekazan) return null;
  return kolejka.find((id) => !poprzedni.includes(id)) ?? null;
}
