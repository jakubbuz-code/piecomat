import { z } from "zod";

/**
 * Połączenia pomostowe instalator–klient (pomysł Kuby): jeden numer Piecomatu, instalator dzwoni z panelu przez operatora
 * i nie widzi numeru klienta. Ma termin (domyślnie 48 h od przydziału) na „spotkanie umówione”; „kontakt stracony”
 * przekazuje zapytanie kolejnej firmie. Tu: ustawienia (tabela Konfiguracja) i czyste reguły – testowane bez bazy.
 *
 * Tryb rozliczenia „za_spotkanie” – decyzja Kuby 19.12.2026 (opłata przy „spotkanie umówione”).
 * WARTOŚCI DOMYŚLNE DO POTWIERDZENIA PRZEZ KUBĘ: termin 48 h, min. 3 próby co ≥ 2 h, limit 3 przekazań, ankieta 3 dni po spotkaniu, progi sprzeczności 1 (ostrzeżenie) i 2 (blokada). Okres przechowywania nagrań
 * celowo pusty (null) – do ustalenia z IOD; dopóki pusty, nagrania nie są kasowane automatycznie.
 */

export const KLUCZ_POMOSTOWYCH = "centralka.pomostowe";

export const TRYBY_ROZLICZENIA = ["za_spotkanie", "za_przyjecie", "za_rozmowe"] as const;
export type TrybRozliczeniaLeada = (typeof TRYBY_ROZLICZENIA)[number];
export const ETYKIETY_TRYBU: Record<TrybRozliczeniaLeada, string> = {
  za_spotkanie: "za umówione spotkanie (opłata przy „spotkanie umówione”)",
  za_przyjecie: "za przyjęcie zapytania (stary model – niezgodny z decyzją z 19.12.2026)",
  za_rozmowe: "za rozmowę (opłata po pierwszej odebranej rozmowie trwającej co najmniej N sekund)",
};

const calk = (min: number, max: number) => z.number().int().min(min).max(max);

export const schematPomostowych = z.object({
  /** Główny przełącznik. Wyłączony = dotychczasowe zasady (przyjęcie, opłata, kontakt po przyjęciu). */
  wlaczony: z.boolean(),
  /** Termin na umówienie spotkania, liczony zegarowo od przydziału [h]. */
  terminGodz: calk(1, 24 * 14),
  /** Minimalna liczba prób połączenia przed „kontakt stracony” (bez odebranej rozmowy). */
  minProb: calk(1, 20),
  /** Minimalny odstęp między liczonymi próbami [min] – próby w różnych porach. */
  odstepProbMin: calk(0, 24 * 60),
  /** Ile razy zapytanie może przejść do kolejnej firmy; potem kolejka konsultanta Piecomatu. */
  maksPrzekazan: calk(0, 10),
  trybRozliczeniaLeada: z.enum(TRYBY_ROZLICZENIA),
  /** Tryb „za_rozmowe”: minimalny czas rozmowy [s]. null = do weryfikacji – opłata dopiero przy „spotkanie umówione”. */
  minSekundRozmowy: calk(1, 3600).nullable(),
  /** Okres przechowywania nagrań [dni]. null = do ustalenia z IOD, bez automatycznego kasowania. */
  okresNagranDni: calk(1, 3650).nullable(),
  /** Po ilu dniach od terminu spotkania wysłać klientowi pytanie „Czy instalator był?”. null = nie wysyłać. */
  dniDoAnkiety: calk(1, 60).nullable(),
  /** Liczba sprzeczności, od której instalator dostaje ostrzeżenie. */
  progOstrzezenia: calk(1, 20),
  /** Liczba sprzeczności, od której przydziały firmy są blokowane. null = bez automatycznej blokady. */
  progBlokady: calk(1, 20).nullable(),
});
export type UstawieniaPomostowe = z.infer<typeof schematPomostowych>;

/** Wartości startowe – do potwierdzenia przez Kubę (patrz komentarz na górze pliku). */
export const domyslnePomostowe: UstawieniaPomostowe = {
  wlaczony: false,
  terminGodz: 48,
  minProb: 3,
  odstepProbMin: 120,
  maksPrzekazan: 3,
  trybRozliczeniaLeada: "za_spotkanie",
  minSekundRozmowy: null,
  okresNagranDni: null,
  dniDoAnkiety: 3,
  progOstrzezenia: 1,
  progBlokady: 2,
};

/** Zapis z bazy scalony z domyślnymi; zapis niezgodny ze schematem = wartości domyślne (moduł wyłączony). */
export function scalPomostowe(zapis: unknown): UstawieniaPomostowe {
  const o = zapis && typeof zapis === "object" && !Array.isArray(zapis) ? zapis : {};
  const w = schematPomostowych.safeParse({ ...domyslnePomostowe, ...o });
  return w.success ? w.data : domyslnePomostowe;
}

export function sprawdzPomostowe(u: unknown): { ok: true; wartosc: UstawieniaPomostowe } | { ok: false; blad: string } {
  const w = schematPomostowych.safeParse(u);
  if (!w.success) {
    const i = w.error.issues[0];
    return { ok: false, blad: `${i.path.join(".") || "ustawienia"}: ${i.message}` };
  }
  if (w.data.progBlokady != null && w.data.progBlokady < w.data.progOstrzezenia) return { ok: false, blad: "Próg blokady nie może być niższy niż próg ostrzeżenia." };
  return { ok: true, wartosc: w.data };
}

/** Czy zapytanie obsługuje się w trybie pomostowym bez wcześniejszego przyjęcia (instalator dzwoni przed opłatą i kontaktem). */
export const bezPrzyjecia = (u: UstawieniaPomostowe) => u.wlaczony && u.trybRozliczeniaLeada !== "za_przyjecie";

// ───────── Termin ─────────

export const terminSpotkania = (przydzielono: Date, u: Pick<UstawieniaPomostowe, "terminGodz">) => new Date(przydzielono.getTime() + u.terminGodz * 3_600_000);

/** Pozostały czas do terminu w formie „1 d 5 h 12 min” / „po terminie”. */
export function pozostalo(termin: Date, teraz: Date): string {
  const ms = termin.getTime() - teraz.getTime();
  if (ms <= 0) return "po terminie";
  const min = Math.floor(ms / 60_000), d = Math.floor(min / 1440), h = Math.floor((min % 1440) / 60), m = min % 60;
  return [d ? `${d} d` : null, h ? `${h} h` : null, `${m} min`].filter(Boolean).join(" ");
}

// ───────── Próby połączeń i „kontakt stracony” ─────────

export interface ProbaPolaczenia { rozpoczeto: Date; odebrane: boolean; kierunek: string; zakonczona: boolean }

/**
 * Próby liczone do warunku „kontakt stracony”: zakończone połączenia z panelu, w kolejności czasu, każda kolejna
 * co najmniej `odstepProbMin` po poprzedniej liczonej (kilka kliknięć pod rząd = jedna próba).
 */
export function liczoneProby(proby: ProbaPolaczenia[], odstepProbMin: number): Date[] {
  const l = proby.filter((p) => p.kierunek === "z_panelu" && p.zakonczona).map((p) => p.rozpoczeto).sort((a, b) => a.getTime() - b.getTime());
  const wynik: Date[] = [];
  for (const t of l) if (!wynik.length || t.getTime() - wynik[wynik.length - 1].getTime() >= odstepProbMin * 60_000) wynik.push(t);
  return wynik;
}

export const POWODY_STRACONEGO = {
  brak_kontaktu: "Klient nie odbiera (wymagana liczba prób)",
  rezygnacja_klienta: "Rezygnacja klienta",
  niewlasciwy_numer: "Niewłaściwy numer",
  poza_obszarem: "Poza obszarem działania",
  inne: "Inny powód (opis)",
} as const;
export type PowodStraconego = keyof typeof POWODY_STRACONEGO;

export interface StanProb { liczone: number; brakuje: number; odebrana: boolean; nastepnaLiczonaOd: Date | null }

export function stanProb(proby: ProbaPolaczenia[], u: Pick<UstawieniaPomostowe, "minProb" | "odstepProbMin">): StanProb {
  const l = liczoneProby(proby, u.odstepProbMin);
  const ost = l[l.length - 1];
  return {
    liczone: l.length,
    brakuje: Math.max(0, u.minProb - l.length),
    odebrana: proby.some((p) => p.odebrane),
    nastepnaLiczonaOd: ost ? new Date(ost.getTime() + u.odstepProbMin * 60_000) : null,
  };
}

/**
 * Czy wolno oznaczyć „kontakt stracony”:
 * - bez odebranej rozmowy: tylko „brak_kontaktu” i dopiero po min. liczbie prób w różnych porach;
 * - po odebranej rozmowie: z powodem z listy („inne” wymaga opisu, min. 10 znaków).
 */
export function mozeStracony(proby: ProbaPolaczenia[], powod: string, opis: string, u: Pick<UstawieniaPomostowe, "minProb" | "odstepProbMin">): { ok: true } | { ok: false; blad: string } {
  if (!(powod in POWODY_STRACONEGO)) return { ok: false, blad: "Wybierz powód." };
  if (opis.length > 1000) return { ok: false, blad: "Opis: maks. 1000 znaków." };
  if (powod === "inne" && opis.trim().length < 10) return { ok: false, blad: "Przy „Inny powód” opisz sytuację (min. 10 znaków)." };
  const s = stanProb(proby, u);
  if (powod === "brak_kontaktu") {
    if (s.brakuje > 0) return { ok: false, blad: `„Kontakt stracony” bez rozmowy wymaga ${u.minProb} prób połączenia w różnych porach (odstęp min. ${u.odstepProbMin} min). Brakuje: ${s.brakuje}.` };
    return { ok: true };
  }
  if (!s.odebrana) return { ok: false, blad: "Ten powód wymaga odebranej rozmowy z klientem przez centralkę. Bez rozmowy wybierz „Klient nie odbiera”." };
  return { ok: true };
}

/** Termin spotkania: przyszły (z tolerancją 1 h na wpis po rozmowie), nie dalej niż 90 dni. */
export function sprawdzTerminSpotkania(t: Date, teraz: Date): string | null {
  if (Number.isNaN(t.getTime())) return "Podaj datę i godzinę spotkania.";
  if (t.getTime() < teraz.getTime() - 3_600_000) return "Termin spotkania nie może być w przeszłości.";
  if (t.getTime() > teraz.getTime() + 90 * 86_400_000) return "Termin spotkania: maks. 90 dni od dziś.";
  return null;
}

// ───────── Sprzeczności ─────────

export type SkutekSprzecznosci = "brak" | "ostrzezenie" | "blokada";
export function skutekSprzecznosci(liczba: number, u: Pick<UstawieniaPomostowe, "progOstrzezenia" | "progBlokady">): SkutekSprzecznosci {
  if (u.progBlokady != null && liczba >= u.progBlokady) return "blokada";
  if (liczba >= u.progOstrzezenia) return "ostrzezenie";
  return "brak";
}

// ───────── Rozliczenie ─────────

/**
 * Moment pobrania opłaty za lead. Model jednolity (decyzja Kuby 19.12.2026): opłata za umówione spotkanie – także gdy
 * moduł pomostowy jest wyłączony (wtedy „spotkanie umówione” = przejście zapytania w status „Oględziny”).
 */
export function oplataPrzy(u: UstawieniaPomostowe, zdarzenie: "przyjecie" | "spotkanie" | "rozmowa", czasSekund = 0): boolean {
  if (!u.wlaczony) return zdarzenie === "spotkanie";
  switch (u.trybRozliczeniaLeada) {
    case "za_przyjecie": return zdarzenie === "przyjecie";
    case "za_spotkanie": return zdarzenie === "spotkanie";
    case "za_rozmowe":
      // Bez progu czasu rozmowy (do weryfikacji) opłata dopiero przy spotkaniu; przy spotkaniu – zawsze (idempotentnie).
      if (zdarzenie === "rozmowa") return u.minSekundRozmowy != null && czasSekund >= u.minSekundRozmowy;
      return zdarzenie === "spotkanie";
  }
}

// ───────── SMS i routing ─────────

export const BRAK_NUMERU = "do weryfikacji";

/** SMS do klienta przy przydziale. Bez skonfigurowanego numeru Piecomatu – bez numeru (nie zgadujemy). */
export function trescSmsPrzydzialu(firma: string, numerPiecomatu: string | null, nagrywane: boolean): string {
  const nazwa = firma.replace(/[\r\n]+/g, " ").slice(0, 60);
  const numer = numerPiecomatu ? ` ${numerPiecomatu}` : "";
  return `Piecomat: w sprawie Twojego zapytania zadzwoni firma ${nazwa} z numeru Piecomatu${numer}.${nagrywane ? " Rozmowy są nagrywane." : ""}`;
}

export type DecyzjaRoutingu = { akcja: "polacz"; zapytanieId: string; instalatorId: string } | { akcja: "konsultant"; powod: string };

/** Statusy, w których klient oddzwaniający łączy się z przydzieloną firmą. */
const AKTYWNE = new Set(["PRZYDZIELONE", "PRZYJETE", "KONTAKT", "OGLEDZINY", "OFERTA", "MONTAZ", "MONTAZ_ZAKONCZONY"]);

/**
 * Połączenie przychodzące na numer Piecomatu: najnowsze aktywne zapytanie z tym numerem telefonu, przydzielone firmie
 * bez blokady → łączymy z tą firmą; w pozostałych przypadkach – konsultant Piecomatu.
 */
export function decyzjaRoutingu(zapytania: { id: string; status: string; instalatorId: string | null; zanonimizowano: Date | null; utworzono: Date; zablokowana?: boolean }[]): DecyzjaRoutingu {
  const z = [...zapytania].sort((a, b) => b.utworzono.getTime() - a.utworzono.getTime()).find((x) => AKTYWNE.has(x.status) && !x.zanonimizowano);
  if (!z) return { akcja: "konsultant", powod: "brak aktywnego zapytania" };
  if (!z.instalatorId) return { akcja: "konsultant", powod: "zapytanie w kolejce konsultanta" };
  if (z.zablokowana) return { akcja: "konsultant", powod: "przydziały firmy zablokowane" };
  return { akcja: "polacz", zapytanieId: z.id, instalatorId: z.instalatorId };
}
