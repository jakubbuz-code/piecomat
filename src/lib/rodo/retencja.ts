/**
 * RODO: okresy przechowywania i anonimizacja (sekcja 16 specyfikacji).
 * Okresy ustala nadzór z inspektorem ochrony danych – domyślnie puste, czyli nic nie jest usuwane automatycznie.
 */

export interface UstawieniaRetencji {
  zapytaniaMies: number | null; // anonimizacja danych klienta w zapytaniach
  dostarczeniaMies: number | null; // usuwanie logów dostarczeń (odpowiedzi systemów instalatorów)
  kodySmsDni: number | null; // usuwanie skrótów kodów SMS po wygaśnięciu
  emaileMies?: number | null; // usuwanie wiadomości ze skrzynki nadawczej (treści z danymi osobowymi)
  poradnikMies?: number | null; // anonimizacja adresów zapisanych na poradnik
}

export const domyslnaRetencja: UstawieniaRetencji = { zapytaniaMies: null, dostarczeniaMies: null, kodySmsDni: null, emaileMies: null, poradnikMies: null };

export function sprawdzRetencje(u: UstawieniaRetencji): string | null {
  const ok = (v: number | null, max: number) => v == null || (Number.isInteger(v) && v >= 1 && v <= max);
  if (!ok(u.zapytaniaMies, 120)) return "Zapytania: 1–120 miesięcy albo puste.";
  if (!ok(u.dostarczeniaMies, 120)) return "Logi dostarczeń: 1–120 miesięcy albo puste.";
  if (!ok(u.kodySmsDni, 365)) return "Kody SMS: 1–365 dni albo puste.";
  if (!ok(u.emaileMies ?? null, 120)) return "Skrzynka e-mail: 1–120 miesięcy albo puste.";
  if (!ok(u.poradnikMies ?? null, 120)) return "Zapisy na poradnik: 1–120 miesięcy albo puste.";
  return null;
}

/** Granica: wszystko utworzone przed tą datą podlega anonimizacji / usunięciu. Null = okres nieustawiony. */
export function granica(teraz: Date, ile: number | null, jednostka: "mies" | "dni"): Date | null {
  if (ile == null) return null;
  const d = new Date(teraz);
  if (jednostka === "dni") d.setUTCDate(d.getUTCDate() - ile);
  else d.setUTCMonth(d.getUTCMonth() - ile);
  return d;
}

/** Pola zapytania po anonimizacji. Zostaje to, co służy statystyce (województwo, powiat, kategoria, dane domu, status). */
export function polaPoAnonimizacji(zrodlo: unknown, teraz: Date) {
  const z = { ...((zrodlo ?? {}) as Record<string, unknown>) };
  delete z.gclid; // identyfikator kliknięcia reklamy
  return {
    imie: "(zanonimizowano)",
    telefon: "",
    email: null,
    ip: null,
    kodPocztowy: "",
    gminaId: null,
    zrodlo: z,
    zanonimizowano: teraz,
  };
}
