/**
 * Wartości uśrednione i współczynniki silnika doboru (sekcja 7) – czyste funkcje, bez bazy.
 *
 * Każdy współczynnik to grupa pól liczbowych (lub wyboru) zapisana w tabeli Konfiguracja pod kluczem `dobor.*`.
 * Nadzór techniczny zapisuje szkic, a potem go zatwierdza; silnik używa WYŁĄCZNIE wartości zatwierdzonych.
 *
 * Kolejność źródeł dla grupy:
 *  1. wartość zatwierdzona przez nadzór (w bazie; `demo: true` = pokazowa z seeda, oznaczana „demo”),
 *  2. wartość orientacyjna wprost ze specyfikacji („spec” – tylko wskaźniki W/m² i próg 25%),
 *  3. brak → null → wynik „do weryfikacji”.
 * Nie wpisujemy tu żadnych współczynników z pamięci. Wartości pokazowe (DEMO) to liczby z fazy A,
 * używane tylko jako dane pokazowe (seed demo albo uruchomienie bez bazy) i zawsze oznaczane „demo”.
 */
import { z } from "zod";
import { przedzialyRokuBudowy, type PrzedzialRoku } from "@/lib/konfiguracja";

export type Ocieplenie = "brak" | "czesciowe" | "pelne" | "nie_wiem";
export const paliwa = ["wegiel", "pellet", "drewno", "gaz", "olej", "prad"] as const;
export type Paliwo = (typeof paliwa)[number];
export const etykietyPaliw: Record<Paliwo, { etykieta: string; jednostka: string }> = {
  wegiel: { etykieta: "węgiel / ekogroszek", jednostka: "t" },
  pellet: { etykieta: "pellet", jednostka: "t" },
  drewno: { etykieta: "drewno", jednostka: "mp" },
  gaz: { etykieta: "gaz ziemny", jednostka: "m³" },
  olej: { etykieta: "olej opałowy", jednostka: "l" },
  prad: { etykieta: "prąd", jednostka: "kWh" },
};

/** Nośniki energii w porównaniu źródeł ciepła (ceny w zł/kWh energii końcowej). */
export const nosnikiPorownania = ["prad", "pellet", "drewno", "gaz", "wegiel", "olej"] as const;
export type NosnikPorownania = (typeof nosnikiPorownania)[number];
export const etykietyNosnikow: Record<NosnikPorownania, string> = { prad: "Prąd", pellet: "Pellet", drewno: "Drewno", gaz: "Gaz ziemny", wegiel: "Węgiel / ekogroszek", olej: "Olej opałowy" };

/** Źródło wartości użytej w obliczeniach. */
export type ZrodloWspolczynnika = "nadzor" | "spec" | "demo" | "brak";

export type WartoscPola = number | string | null;
export type PolaGrupy = Record<string, WartoscPola>;

export interface DefinicjaPola {
  pole: string;
  etykieta: string;
  jednostka?: string;
  /** Lista dozwolonych wartości (pole wyboru); bez niej – liczba. */
  opcje?: { wartosc: string; etykieta: string }[];
  min?: number;
  max?: number;
}

export interface DefinicjaGrupy {
  klucz: string;
  nazwa: string;
  opis: string;
  pola: DefinicjaPola[];
  /** Wartości orientacyjne wprost ze specyfikacji (do kalibracji przez nadzór). */
  spec?: PolaGrupy;
  /** Wartości pokazowe fazy A – tylko seed demo / tryb bez bazy, zawsze z etykietą „demo”. */
  demo?: PolaGrupy;
  /** Dodatkowe reguły spójności (np. min ≤ max, monotoniczność). Zwraca komunikaty błędów. */
  sprawdz?: (p: PolaGrupy) => string[];
}

const ocieplenia: { w: Ocieplenie; e: string }[] = [
  { w: "brak", e: "brak ocieplenia" }, { w: "czesciowe", e: "częściowe" }, { w: "pelne", e: "pełne" }, { w: "nie_wiem", e: "„nie wiem”" },
];

const num = (v: WartoscPola | undefined): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

export const grupyWspolczynnikow: DefinicjaGrupy[] = [
  {
    klucz: "dobor.wskazniki_w_m2",
    nazwa: "Wskaźniki W/m² wg roku budowy",
    opis: "Metoda wskaźnikowa (sekcja 7.2). Przedział min–max dla każdego okresu budowy; ocieplenie wyznacza położenie w przedziale.",
    pola: przedzialyRokuBudowy.flatMap((p) => [
      { pole: `${p.klucz}_min`, etykieta: `${p.etykieta} – min`, jednostka: "W/m²", min: 1, max: 1000 },
      { pole: `${p.klucz}_max`, etykieta: `${p.etykieta} – max`, jednostka: "W/m²", min: 1, max: 1000 },
    ]),
    spec: Object.fromEntries(przedzialyRokuBudowy.flatMap((p) => [[`${p.klucz}_min`, p.wm2[0]], [`${p.klucz}_max`, p.wm2[1]]])),
    sprawdz: (v) => przedzialyRokuBudowy.flatMap((p) => {
      const a = num(v[`${p.klucz}_min`]); const b = num(v[`${p.klucz}_max`]);
      if ((a == null) !== (b == null)) return [`${p.etykieta}: podaj obie granice albo żadnej.`];
      return a != null && b != null && a > b ? [`${p.etykieta}: min nie może być większe niż max.`] : [];
    }),
  },
  {
    klucz: "dobor.pozycja_ocieplenia",
    nazwa: "Położenie w przedziale W/m² wg ocieplenia",
    opis: "0 = dolna granica przedziału, 1 = górna. Słabsze ocieplenie nie może dawać niższej wartości niż lepsze.",
    pola: ocieplenia.map((o) => ({ pole: o.w, etykieta: o.e, min: 0, max: 1 })),
    demo: { brak: 1, czesciowe: 0.5, pelne: 0, nie_wiem: 0.5 },
    sprawdz: (v) => {
      const [b, c, p] = [num(v.brak), num(v.czesciowe), num(v.pelne)];
      const bledy: string[] = [];
      if (b != null && c != null && b < c) bledy.push("„Brak ocieplenia” musi być ≥ „częściowe”.");
      if (c != null && p != null && c < p) bledy.push("„Częściowe” musi być ≥ „pełne”.");
      return bledy;
    },
  },
  {
    klucz: "dobor.prog_rozbieznosci",
    nazwa: "Próg rozbieżności metod",
    opis: "Różnica metody zużycia i wskaźnikowej powyżej progu → zapytanie do weryfikacji, rekomendacja oględzin (sekcja 7.3).",
    pola: [{ pole: "procent", etykieta: "Próg", jednostka: "%", min: 1, max: 100 }],
    spec: { procent: 25 },
  },
  {
    klucz: "dobor.rownowazne_godziny",
    nazwa: "Równoważna liczba godzin pracy",
    opis: "Metoda zużycia: moc = roczna energia / równoważne godziny pracy w roku (sekcja 7.1).",
    pola: [{ pole: "godziny", etykieta: "Godziny w roku", jednostka: "h", min: 1, max: 8760 }],
    demo: { godziny: 2000 },
  },
  {
    klucz: "dobor.paliwa",
    nazwa: "Wartości opałowe i sprawności starych źródeł",
    opis: "Metoda zużycia: zużycie × wartość opałowa × sprawność starego źródła = roczna energia.",
    pola: paliwa.flatMap((p) => [
      { pole: `${p}_kwh`, etykieta: `${etykietyPaliw[p].etykieta} – wartość opałowa`, jednostka: `kWh/${etykietyPaliw[p].jednostka}`, min: 0.001, max: 100000 },
      { pole: `${p}_sprawnosc`, etykieta: `${etykietyPaliw[p].etykieta} – sprawność starego źródła`, jednostka: "0–1", min: 0.01, max: 1 },
    ]),
    demo: {
      wegiel_kwh: 7000, wegiel_sprawnosc: 0.6, pellet_kwh: 4800, pellet_sprawnosc: 0.85, drewno_kwh: 1600, drewno_sprawnosc: 0.6,
      gaz_kwh: 10, gaz_sprawnosc: 0.85, olej_kwh: 10, olej_sprawnosc: 0.85, prad_kwh: 1, prad_sprawnosc: 1,
    },
  },
  {
    klucz: "dobor.dane_domyslne",
    nazwa: "Wartości przyjmowane przy „nie wiem”",
    opis: "Uśrednione dane domu, gdy klient nie zna odpowiedzi. Puste = wynik do weryfikacji.",
    pola: [
      { pole: "metraz", etykieta: "Metraż", jednostka: "m²", min: 1, max: 2000 },
      { pole: "rok", etykieta: "Przedział roku budowy", opcje: przedzialyRokuBudowy.map((p) => ({ wartosc: p.klucz, etykieta: p.etykieta })) },
      { pole: "osoby", etykieta: "Liczba osób (C.W.U.)", min: 1, max: 20 },
    ],
    demo: { metraz: 120, rok: "1996-2008", osoby: null },
  },
  {
    klucz: "dobor.cwu",
    nazwa: "Ciepła woda użytkowa (C.W.U.)",
    opis: "Zużycie na osobę → pojemność zasobnika i dodatkowa moc (sekcja 7.4).",
    pola: [
      { pole: "litry_na_osobe", etykieta: "Dobowe zużycie C.W.U. na osobę", jednostka: "l/doba", min: 1, max: 500 },
      { pole: "mnoznik_zasobnika", etykieta: "Pojemność zasobnika / dobowe zużycie", jednostka: "×", min: 0.1, max: 10 },
      { pole: "krok_zasobnika", etykieta: "Zaokrąglenie pojemności zasobnika w górę do", jednostka: "l", min: 1, max: 1000 },
      { pole: "moc_na_osobe", etykieta: "Dodatkowa moc na C.W.U. na osobę", jednostka: "kW", min: 0, max: 10 },
    ],
  },
  {
    klucz: "dobor.zakres_metrazu",
    nazwa: "Zakres metrażu dla automatycznego doboru",
    opis: "Metraż spoza zakresu → wynik do weryfikacji (oględziny). Puste = bez ograniczenia.",
    pola: [
      { pole: "min", etykieta: "Najmniejszy metraż", jednostka: "m²", min: 1, max: 10000 },
      { pole: "max", etykieta: "Największy metraż", jednostka: "m²", min: 1, max: 10000 },
    ],
    sprawdz: (v) => (num(v.min) != null && num(v.max) != null && num(v.min)! > num(v.max)! ? ["Min nie może być większe niż max."] : []),
  },
  // ── Porównanie źródeł ciepła (sekcja 8a): założenia edytowalne w panelu, zatwierdzane przez nadzór ──
  {
    klucz: "porownanie.ceny_energii",
    nazwa: "Porównanie źródeł: ceny energii i paliw",
    opis: "Cena energii końcowej w zł/kWh (sekcja 8a). Puste = koszt roczny „do weryfikacji”, dopóki klient nie wpisze własnej ceny.",
    pola: nosnikiPorownania.map((n) => ({ pole: n, etykieta: etykietyNosnikow[n], jednostka: "zł/kWh", min: 0.001, max: 20 })),
    demo: { prad: 1.0, pellet: 0.33, drewno: 0.2, gaz: 0.35, wegiel: 0.25, olej: null },
  },
  {
    klucz: "porownanie.sprawnosci",
    nazwa: "Porównanie źródeł: sprawności domyślne",
    opis: "Używane tylko, gdy karta urządzenia z zestawu nie podaje sprawności / SCOP. Puste = „brak danych”.",
    pola: [
      { pole: "pompa_scop35", etykieta: "Pompa ciepła – SCOP przy 35°C", min: 0.5, max: 10 },
      { pole: "pompa_scop55", etykieta: "Pompa ciepła – SCOP przy 55°C", min: 0.5, max: 10 },
      { pole: "pellet", etykieta: "Kocioł na pellet – sprawność", jednostka: "0–1", min: 0.01, max: 1.2 },
      { pole: "drewno", etykieta: "Kocioł zgazowujący drewno – sprawność", jednostka: "0–1", min: 0.01, max: 1.2 },
      { pole: "gaz", etykieta: "Kocioł gazowy kondensacyjny – sprawność", jednostka: "0–1", min: 0.01, max: 1.2 },
    ],
  },
  {
    klucz: "porownanie.horyzont",
    nazwa: "Porównanie źródeł: horyzont wykresu",
    opis: "Liczba lat na wykresie kosztu łącznego (sekcja 8a podaje 10 i 15 lat tylko jako przykład). Brak wartości = brak kosztu łącznego i wykresu („Horyzont do weryfikacji”). Klient może podać własny horyzont na stronie.",
    pola: [{ pole: "lata", etykieta: "Horyzont", jednostka: "lata", min: 1, max: 30 }],
    // Bez wartości „spec”: przykład ze specyfikacji nie jest założeniem. Tylko seed demo (oznaczony „demo”).
    demo: { lata: 15 },
  },
];

export type KluczWspolczynnika = string;
export const grupa = (klucz: string) => grupyWspolczynnikow.find((g) => g.klucz === klucz);

/** Wiersz tabeli Konfiguracja dla grupy `dobor.*` (pole `wartosc` w JSON). */
export interface ZapisWspolczynnika {
  /** Wartość zatwierdzona (używana w doborze) albo null. */
  wartosc: PolaGrupy | null;
  demo?: boolean;
  /** Propozycja czekająca na zatwierdzenie (nieużywana w doborze). */
  szkic?: { wartosc: PolaGrupy; zaproponowal: string; kiedy: string; notatka?: string | null } | null;
  zatwierdzono?: string | null;
  notatka?: string | null;
}

/** Bezpieczne odczytanie JSON z bazy. Niepoprawny zapis = brak wartości. */
export function parsujZapis(json: unknown): ZapisWspolczynnika {
  if (!json || typeof json !== "object") return { wartosc: null };
  const o = json as Record<string, unknown>;
  const pola = (x: unknown): PolaGrupy | null => {
    if (!x || typeof x !== "object" || Array.isArray(x)) return null;
    const w: PolaGrupy = {};
    for (const [k, v] of Object.entries(x)) w[k] = typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" ? v : null;
    return w;
  };
  const s = o.szkic as Record<string, unknown> | null | undefined;
  return {
    wartosc: pola(o.wartosc),
    demo: o.demo === true,
    szkic: s && pola(s.wartosc) ? { wartosc: pola(s.wartosc)!, zaproponowal: String(s.zaproponowal ?? ""), kiedy: String(s.kiedy ?? ""), notatka: typeof s.notatka === "string" ? s.notatka : null } : null,
    zatwierdzono: typeof o.zatwierdzono === "string" ? o.zatwierdzono : null,
    notatka: typeof o.notatka === "string" ? o.notatka : null,
  };
}

/** Walidacja pól grupy (z formularza panelu). Puste pole = null (do weryfikacji) – zawsze dozwolone. */
export function walidujPola(def: DefinicjaGrupy, surowe: Record<string, string | undefined>): { ok: true; wartosc: PolaGrupy } | { ok: false; bledy: string[] } {
  const wartosc: PolaGrupy = {};
  const bledy: string[] = [];
  for (const p of def.pola) {
    const t = (surowe[p.pole] ?? "").trim();
    if (!t) { wartosc[p.pole] = null; continue; }
    if (p.opcje) {
      if (!p.opcje.some((o) => o.wartosc === t)) bledy.push(`${p.etykieta}: niedozwolona wartość.`);
      else wartosc[p.pole] = t;
      continue;
    }
    const n = Number(t.replace(/\s/g, "").replace(",", "."));
    if (!Number.isFinite(n)) { bledy.push(`${p.etykieta}: to nie jest liczba.`); continue; }
    if (p.min != null && n < p.min) bledy.push(`${p.etykieta}: minimum ${p.min}.`);
    else if (p.max != null && n > p.max) bledy.push(`${p.etykieta}: maksimum ${p.max}.`);
    wartosc[p.pole] = n;
  }
  if (!bledy.length && def.sprawdz) bledy.push(...def.sprawdz(wartosc));
  return bledy.length ? { ok: false, bledy } : { ok: true, wartosc };
}

/**
 * Zapis wartości pokazowych w seedzie: zatwierdzony (używany w doborze) tylko w trybie demo (DEMO_MODE=true);
 * poza nim – szkic do przejrzenia przez nadzór, bez zatwierdzenia (zatwierdzil = null, wartość null).
 */
export function zapisWspolczynnikaZSeedu(demo: PolaGrupy, trybDemo: boolean, teraz = new Date()): { wartosc: ZapisWspolczynnika; zatwierdzil: string | null } {
  const notatka = "Wartości pokazowe fazy A – do zastąpienia przez nadzór techniczny.";
  return trybDemo
    ? { wartosc: { wartosc: demo, demo: true, szkic: null, notatka }, zatwierdzil: "seed (demo)" }
    : { wartosc: { wartosc: null, demo: false, szkic: { wartosc: demo, zaproponowal: "seed (demo)", kiedy: teraz.toISOString(), notatka }, notatka: null }, zatwierdzil: null };
}

// ───────── Formularze panelu nadzoru (zod) ─────────

export const LIMITY_WSPOLCZYNNIKOW = { klucz: 64, pole: 32, notatka: 500, znacznik: 64 } as const;

export const KluczWspolczynnikaZ = z.string().trim().min(1, "Nieznany współczynnik.").max(LIMITY_WSPOLCZYNNIKOW.klucz, "Nieznany współczynnik.");

const FormularzSzkicuZ = z.object({
  klucz: KluczWspolczynnikaZ,
  notatka: z.string().trim().max(LIMITY_WSPOLCZYNNIKOW.notatka, `Uzasadnienie: maksymalnie ${LIMITY_WSPOLCZYNNIKOW.notatka} znaków.`).optional().transform((v) => v || null),
  pola: z.record(z.string(), z.string().max(LIMITY_WSPOLCZYNNIKOW.pole, `Wartość pola: maksymalnie ${LIMITY_WSPOLCZYNNIKOW.pole} znaków.`).optional()),
});

/** Formularz szkicu: klucz grupy, wartości pól (reguły walidujPola) i uzasadnienie. */
export function walidujFormularzSzkicu(wejscie: { klucz?: unknown; notatka?: unknown; pola: Record<string, unknown> }):
  { ok: true; def: DefinicjaGrupy; wartosc: PolaGrupy; notatka: string | null } | { ok: false; blad: string } {
  const w = FormularzSzkicuZ.safeParse(wejscie);
  if (!w.success) return { ok: false, blad: w.error.issues[0]?.message ?? "Niepoprawne dane formularza." };
  const def = grupa(w.data.klucz);
  if (!def) return { ok: false, blad: "Nieznany współczynnik." };
  const surowe = Object.fromEntries(def.pola.map((p) => [p.pole, w.data.pola[p.pole]]));
  const v = walidujPola(def, surowe);
  return v.ok ? { ok: true, def, wartosc: v.wartosc, notatka: w.data.notatka } : { ok: false, blad: v.bledy.join(" ") };
}

const FormularzZatwierdzeniaZ = z.object({
  klucz: KluczWspolczynnikaZ,
  /** Znacznik szkicu widzianego przez nadzór (szkic.kiedy) – zatwierdzamy tylko tę wersję. */
  szkic: z.string().trim().min(1, "Brak znacznika szkicu – odśwież stronę.").max(LIMITY_WSPOLCZYNNIKOW.znacznik, "Niepoprawny znacznik szkicu."),
});

export function walidujFormularzZatwierdzenia(wejscie: { klucz?: unknown; szkic?: unknown }):
  { ok: true; def: DefinicjaGrupy; znacznik: string } | { ok: false; blad: string } {
  const w = FormularzZatwierdzeniaZ.safeParse(wejscie);
  if (!w.success) return { ok: false, blad: w.error.issues[0]?.message ?? "Niepoprawne dane formularza." };
  const def = grupa(w.data.klucz);
  return def ? { ok: true, def, znacznik: w.data.szkic } : { ok: false, blad: "Nieznany współczynnik." };
}

/** Znacznik wersji szkicu (do formularza zatwierdzenia). */
export const znacznikSzkicu = (z: ZapisWspolczynnika) => z.szkic?.kiedy || null;

/** Czy szkic w bazie to ta sama wersja, którą nadzór widział (brak zmian między wczytaniem strony a zatwierdzeniem). */
export const szkicAktualny = (z: ZapisWspolczynnika, znacznik: string) => !!z.szkic && !!znacznikSzkicu(z) && znacznikSzkicu(z) === znacznik;

export interface WartoscRozwiazana { pola: PolaGrupy; zrodlo: ZrodloWspolczynnika }

/**
 * Rozwiązanie wartości grupy: zatwierdzona z bazy → spec → (tylko tryb demo bez bazy) demo → brak.
 * `trybDemoBezBazy` – aplikacja bez bazy (podgląd fazy A): używamy wartości pokazowych z oznaczeniem „demo”.
 */
export function rozwiazGrupe(def: DefinicjaGrupy, zapis: ZapisWspolczynnika | undefined, trybDemoBezBazy: boolean): WartoscRozwiazana {
  const puste = Object.fromEntries(def.pola.map((p) => [p.pole, null])) as PolaGrupy;
  if (zapis?.wartosc) return { pola: { ...puste, ...zapis.wartosc }, zrodlo: zapis.demo ? "demo" : "nadzor" };
  if (def.spec) return { pola: { ...puste, ...def.spec }, zrodlo: "spec" };
  if (trybDemoBezBazy && def.demo) return { pola: { ...puste, ...def.demo }, zrodlo: "demo" };
  return { pola: puste, zrodlo: "brak" };
}

/** Współczynniki w postaci używanej przez silnik doboru. null = brak zatwierdzonej wartości → „do weryfikacji”. */
export interface WspolczynnikiDoboru {
  wskaznikiWm2: Record<PrzedzialRoku, [number, number] | null>;
  pozycjaOcieplenia: Record<Ocieplenie, number | null>;
  /** Ułamek (0,25 = 25%). */
  progRozbieznosci: number | null;
  rownowazneGodziny: number | null;
  paliwa: Record<Paliwo, { kWhNaJednostke: number | null; sprawnoscStara: number | null }>;
  domyslne: { metraz: number | null; rok: PrzedzialRoku | null; osoby: number | null };
  cwu: { litryNaOsobe: number | null; mnoznikZasobnika: number | null; krokZasobnikaL: number | null; mocNaOsobeKw: number | null };
  zakresMetrazu: { min: number | null; max: number | null };
  /** Założenia porównania źródeł ciepła (sekcja 8a); null = do weryfikacji. */
  porownanie: {
    cenyEnergii: Record<NosnikPorownania, number | null>;
    sprawnosci: { pompaScop35: number | null; pompaScop55: number | null; pellet: number | null; drewno: number | null; gaz: number | null };
    horyzontLat: number | null;
  };
  /** Źródło każdej grupy (klucz Konfiguracja → źródło) – do oznaczeń „demo” / „spec” w wyniku. */
  zrodla: Record<string, ZrodloWspolczynnika>;
}

export function zbudujWspolczynniki(zapisy: Record<string, ZapisWspolczynnika | undefined>, trybDemoBezBazy: boolean): WspolczynnikiDoboru {
  const r = Object.fromEntries(grupyWspolczynnikow.map((g) => [g.klucz, rozwiazGrupe(g, zapisy[g.klucz], trybDemoBezBazy)])) as Record<string, WartoscRozwiazana>;
  const v = (k: string, p: string) => r[k].pola[p];
  const n = (k: string, p: string) => num(v(k, p));
  const wskazniki = Object.fromEntries(przedzialyRokuBudowy.map((p) => {
    const a = n("dobor.wskazniki_w_m2", `${p.klucz}_min`); const b = n("dobor.wskazniki_w_m2", `${p.klucz}_max`);
    return [p.klucz, a != null && b != null && a <= b ? [a, b] : null];
  })) as Record<PrzedzialRoku, [number, number] | null>;
  const proc = n("dobor.prog_rozbieznosci", "procent");
  const rok = v("dobor.dane_domyslne", "rok");
  return {
    wskaznikiWm2: wskazniki,
    pozycjaOcieplenia: Object.fromEntries(ocieplenia.map((o) => [o.w, n("dobor.pozycja_ocieplenia", o.w)])) as Record<Ocieplenie, number | null>,
    progRozbieznosci: proc == null ? null : proc / 100,
    rownowazneGodziny: n("dobor.rownowazne_godziny", "godziny"),
    paliwa: Object.fromEntries(paliwa.map((p) => [p, { kWhNaJednostke: n("dobor.paliwa", `${p}_kwh`), sprawnoscStara: n("dobor.paliwa", `${p}_sprawnosc`) }])) as WspolczynnikiDoboru["paliwa"],
    domyslne: {
      metraz: n("dobor.dane_domyslne", "metraz"),
      rok: przedzialyRokuBudowy.some((p) => p.klucz === rok) ? (rok as PrzedzialRoku) : null,
      osoby: n("dobor.dane_domyslne", "osoby"),
    },
    cwu: {
      litryNaOsobe: n("dobor.cwu", "litry_na_osobe"), mnoznikZasobnika: n("dobor.cwu", "mnoznik_zasobnika"),
      krokZasobnikaL: n("dobor.cwu", "krok_zasobnika"), mocNaOsobeKw: n("dobor.cwu", "moc_na_osobe"),
    },
    zakresMetrazu: { min: n("dobor.zakres_metrazu", "min"), max: n("dobor.zakres_metrazu", "max") },
    porownanie: {
      cenyEnergii: Object.fromEntries(nosnikiPorownania.map((x) => [x, n("porownanie.ceny_energii", x)])) as Record<NosnikPorownania, number | null>,
      sprawnosci: {
        pompaScop35: n("porownanie.sprawnosci", "pompa_scop35"), pompaScop55: n("porownanie.sprawnosci", "pompa_scop55"),
        pellet: n("porownanie.sprawnosci", "pellet"), drewno: n("porownanie.sprawnosci", "drewno"), gaz: n("porownanie.sprawnosci", "gaz"),
      },
      horyzontLat: n("porownanie.horyzont", "lata"),
    },
    zrodla: Object.fromEntries(Object.entries(r).map(([k, x]) => [k, x.zrodlo])),
  };
}

/** Wartości pokazowe (jak w fazie A) – podgląd bez bazy. Zawsze oznaczane „demo”. */
export const wspolczynnikiPokazowe = () => zbudujWspolczynniki({}, true);

export const etykietyZrodel: Record<ZrodloWspolczynnika, string> = {
  nadzor: "zatwierdzone przez nadzór",
  spec: "orientacyjne ze specyfikacji, do kalibracji",
  demo: "demo",
  brak: "brak – do weryfikacji",
};
