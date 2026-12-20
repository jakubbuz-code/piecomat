export interface PrzydzialDoStatystyk {
  instalatorId: string;
  przydzielono: Date;
  zakonczono: Date | null;
  /** SPOTKANIE (połączenia pomostowe) liczy się jak przyjęcie, STRACONY – jak odrzucenie. */
  wynik: "AKTYWNY" | "PRZYJETY" | "ODRZUCONY" | "WYGASLY" | "COFNIETY" | "SPOTKANIE" | "STRACONY";
}

export interface StatystykaInstalatora {
  instalatorId: string;
  przydzielone: number;
  przyjete: number;
  odrzucone: number;
  wygasle: number;
  medianaMin: number | null; // czas od przydziału do przyjęcia
  skutecznosc: number | null; // % przyjętych wśród zakończonych
}

const mediana = (l: number[]) => {
  if (!l.length) return null;
  const s = [...l].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export function statystykiCzasuReakcji(lista: PrzydzialDoStatystyk[]): StatystykaInstalatora[] {
  const grupy = new Map<string, PrzydzialDoStatystyk[]>();
  for (const p of lista) grupy.set(p.instalatorId, [...(grupy.get(p.instalatorId) ?? []), p]);
  return [...grupy].map(([instalatorId, l]) => {
    const jako = (w: PrzydzialDoStatystyk["wynik"]) => (w === "SPOTKANIE" ? "PRZYJETY" : w === "STRACONY" ? "ODRZUCONY" : w);
    const ile = (w: PrzydzialDoStatystyk["wynik"]) => l.filter((p) => jako(p.wynik) === w).length;
    const czasy = l.filter((p) => jako(p.wynik) === "PRZYJETY" && p.zakonczono).map((p) => (p.zakonczono!.getTime() - p.przydzielono.getTime()) / 60_000);
    const zakonczone = ile("PRZYJETY") + ile("ODRZUCONY") + ile("WYGASLY");
    const m = mediana(czasy);
    return {
      instalatorId, przydzielone: l.length, przyjete: ile("PRZYJETY"), odrzucone: ile("ODRZUCONY"), wygasle: ile("WYGASLY"),
      medianaMin: m == null ? null : Math.round(m),
      skutecznosc: zakonczone ? Math.round((ile("PRZYJETY") / zakonczone) * 100) : null,
    };
  }).sort((a, b) => b.przydzielone - a.przydzielone);
}
