/** Statusy kampanii reklamowej i dozwolone przejścia (15g). Czyste funkcje. */

export type StatusKampanii = "SZKIC" | "DO_AKCEPTACJI" | "ZAAKCEPTOWANA" | "ODRZUCONA" | "WSTRZYMANA" | "ZAKONCZONA";

export const ETYKIETY_KAMPANII: Record<StatusKampanii, string> = {
  SZKIC: "szkic", DO_AKCEPTACJI: "czeka na akceptację nadzoru", ZAAKCEPTOWANA: "zaakceptowana",
  ODRZUCONA: "odrzucona", WSTRZYMANA: "wstrzymana", ZAKONCZONA: "zakończona",
};

export type Decyzja = "zglos" | "akceptuj" | "odrzuc" | "wstrzymaj" | "wznow" | "zakoncz";

const PRZEJSCIA: Record<Decyzja, { z: StatusKampanii[]; na: StatusKampanii }> = {
  zglos: { z: ["SZKIC", "ODRZUCONA"], na: "DO_AKCEPTACJI" },
  akceptuj: { z: ["DO_AKCEPTACJI"], na: "ZAAKCEPTOWANA" },
  odrzuc: { z: ["DO_AKCEPTACJI"], na: "ODRZUCONA" },
  wstrzymaj: { z: ["ZAAKCEPTOWANA"], na: "WSTRZYMANA" },
  // Wznowienie wraca do akceptacji – nadzór ponownie zatwierdza kampanię.
  wznow: { z: ["WSTRZYMANA"], na: "DO_AKCEPTACJI" },
  zakoncz: { z: ["ZAAKCEPTOWANA", "WSTRZYMANA"], na: "ZAKONCZONA" },
};

export type WynikDecyzji = { ok: true; na: StatusKampanii } | { ok: false; blad: string };

export function decyzjaKampanii(obecny: StatusKampanii, d: Decyzja, o: { maKreacje: boolean; powod?: string }): WynikDecyzji {
  const p = PRZEJSCIA[d];
  if (!p.z.includes(obecny)) return { ok: false, blad: `Niedozwolona zmiana: kampania ma status „${ETYKIETY_KAMPANII[obecny]}”.` };
  if ((d === "zglos" || d === "akceptuj") && !o.maKreacje) return { ok: false, blad: "Kampania wymaga kreacji (obrazu) przed akceptacją." };
  if (d === "odrzuc" && (o.powod ?? "").trim().length < 5) return { ok: false, blad: "Podaj powód odrzucenia (min. 5 znaków)." };
  return { ok: true, na: p.na };
}

/** Edycja treści kampanii tylko w szkicu albo po odrzuceniu (po akceptacji zmiana wymagałaby ponownej akceptacji). */
export const moznaEdytowac = (s: StatusKampanii) => s === "SZKIC" || s === "ODRZUCONA";
