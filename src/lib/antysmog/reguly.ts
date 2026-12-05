/**
 * Przepisy antysmogowe (sekcja 10): reguły per województwo i wyjątki gminne, z datami obowiązywania.
 * Czyste funkcje bez bazy, testowalne. Treść reguł uzupełnia właściciel – nic nie wpisujemy z pamięci.
 *
 * Historia: każda edycja to nowy wiersz w tej samej grupie (wersja + 1). Obecna treść reguły = najwyższa wersja w grupie.
 * W regionie może być kilka grup (np. obecna uchwała i nowa od przyszłej daty) – obowiązuje ta z najpóźniejszą
 * datą „od” spośród obejmujących dany dzień. Reguła gminna (wyjątek) ma pierwszeństwo przed wojewódzką.
 */
import { z } from "zod";
import type { TakNie } from "@/lib/typy";

export const paliwa = ["wegiel", "drewno", "pellet", "gaz", "olej"] as const;
export type Paliwo = (typeof paliwa)[number];
export const etykietyPaliw: Record<Paliwo, string> = { wegiel: "węgiel / ekogroszek", drewno: "drewno", pellet: "pellet", gaz: "gaz", olej: "olej opałowy" };

/** Paliwa spalane przez urządzenia danej kategorii (klasyfikacja kategorii, nie parametr techniczny). */
export const paliwaKategorii: Record<string, Paliwo[]> = {
  "kociol-pellet": ["pellet"],
  "kociol-zgazowujacy-drewno": ["drewno"],
  "kociol-drewno-pellet": ["drewno", "pellet"],
  "kociol-ekogroszek": ["wegiel"],
  "kominek-plaszcz-wodny": ["drewno"],
  "kociol-gazowy": ["gaz"],
  "kociol-olejowy": ["olej"],
};

const PALIWA_STALE: Paliwo[] = ["wegiel", "drewno", "pellet"];
export const naPaliwoStale = (kategoria: string) => (paliwaKategorii[kategoria] ?? []).some((p) => PALIWA_STALE.includes(p));

const tekst = (max: number) => z.string().trim().max(max).nullable().default(null);

export const TrescRegulyAntysmogowej = z.object({
  /** Kategorie urządzeń zakazane w regionie (slug kategorii). */
  zakazaneKategorie: z.array(z.string().min(1).max(80)).default([]),
  /** Paliwa zakazane w regionie. */
  zakazanePaliwa: z.array(z.enum(paliwa)).default([]),
  /** Czy kotły na paliwo stałe muszą spełniać ekoprojekt. null = nie określono. */
  wymagaEkoprojektu: z.boolean().nullable().default(null),
  /** Wymagana klasa kotła (opisowo, np. z uchwały). Informacja dla klienta i instalatora. */
  wymaganaKlasa: tekst(200),
  nazwaUchwaly: tekst(300),
  opis: tekst(4000),
  zrodloUrl: z.url({ protocol: /^https?$/ }).max(500).nullable().default(null),
});
export type TrescRegulyAntysmogowej = z.infer<typeof TrescRegulyAntysmogowej>;

export const pustaTresc = (): TrescRegulyAntysmogowej => TrescRegulyAntysmogowej.parse({});

export function parsujTresc(json: unknown): TrescRegulyAntysmogowej {
  const w = TrescRegulyAntysmogowej.safeParse(json ?? {});
  return w.success ? w.data : pustaTresc();
}

/** Reguła bez żadnego ograniczenia ani opisu = treść jeszcze nieuzupełniona. */
export const trescPusta = (t: TrescRegulyAntysmogowej) =>
  t.zakazaneKategorie.length === 0 && t.zakazanePaliwa.length === 0 && t.wymagaEkoprojektu == null && !t.wymaganaKlasa && !t.opis && !t.nazwaUchwaly;

export const normalizujGmine = (g: string | null | undefined) => {
  const t = (g ?? "").trim().replace(/\s+/g, " ");
  return t ? t.toLocaleLowerCase("pl") : null;
};

export interface WierszRegulyAntysmogowej {
  id?: string;
  grupa: string;
  wersja: number;
  /** Nazwa województwa. */
  woj: string;
  /** Nazwa gminy (wyjątek gminny) albo null = całe województwo. */
  gmina: string | null;
  tresc: TrescRegulyAntysmogowej;
  obowiazujeOd: Date | null;
  obowiazujeDo: Date | null;
  zmienil?: string | null;
  utworzono?: Date;
  demo?: boolean;
}

/** Obecne wersje reguł (najwyższa wersja w każdej grupie). */
export function obecneWersje(wiersze: WierszRegulyAntysmogowej[]): WierszRegulyAntysmogowej[] {
  const m = new Map<string, WierszRegulyAntysmogowej>();
  for (const w of wiersze) {
    const b = m.get(w.grupa);
    if (!b || w.wersja > b.wersja) m.set(w.grupa, w);
  }
  return [...m.values()];
}

const obejmuje = (w: WierszRegulyAntysmogowej, t: number) =>
  (w.obowiazujeOd == null || w.obowiazujeOd.getTime() <= t) && (w.obowiazujeDo == null || t < w.obowiazujeDo.getTime());

/** Reguła obowiązująca w danym dniu dla regionu: najpierw (uzupełniony) wyjątek gminny, potem województwo. */
export function regulaDlaRegionu(wiersze: WierszRegulyAntysmogowej[], woj: string, gmina: string | null | undefined, data: Date): WierszRegulyAntysmogowej | null {
  const t = data.getTime();
  const g = normalizujGmine(gmina);
  const wWoj = obecneWersje(wiersze).filter((w) => w.woj === woj && obejmuje(w, t));
  const odT = (w: WierszRegulyAntysmogowej) => w.obowiazujeOd?.getTime() ?? -Infinity;
  const utwT = (w: WierszRegulyAntysmogowej) => w.utworzono?.getTime() ?? -Infinity;
  // Najpóźniejsza data „od”; remis – reguła zapisana później (utworzono malejąco). Wersje różnych grup są nieporównywalne.
  const najnowsza = (lista: WierszRegulyAntysmogowej[]) =>
    [...lista].sort((a, b) => odT(b) - odT(a) || utwT(b) - utwT(a) || b.wersja - a.wersja)[0] ?? null;
  // Wyjątek gminny z pustą (nieuzupełnioną) treścią pomijamy – obowiązuje wtedy reguła wojewódzka.
  const gminne = g ? wWoj.filter((w) => normalizujGmine(w.gmina) === g && !trescPusta(w.tresc)) : [];
  return najnowsza(gminne) ?? najnowsza(wWoj.filter((w) => w.gmina == null));
}

export interface UrzadzenieDoSprawdzenia {
  kategoria: string;
  ekoprojekt?: TakNie;
}

export type StatusPrzepisow = "dozwolone" | "niedozwolone" | "do_weryfikacji" | "brak_reguly";

export interface WynikPrzepisow {
  status: StatusPrzepisow;
  powod: string;
  regula: WierszRegulyAntysmogowej | null;
}

const zrodloReguly = (r: WierszRegulyAntysmogowej) =>
  `${r.gmina ? `gmina ${r.gmina}` : `woj. ${r.woj}`}${r.tresc.nazwaUchwaly ? ` – ${r.tresc.nazwaUchwaly}` : ""}`;

/**
 * Czy urządzenie (kategoria, ekoprojekt) jest dozwolone w regionie w danym dniu.
 * „brak_reguly” – nie ma reguły albo jej treść nie jest jeszcze uzupełniona (nie zgadujemy).
 */
export function dozwoloneWRegionie(u: UrzadzenieDoSprawdzenia, wiersze: WierszRegulyAntysmogowej[], woj: string | null | undefined, gmina: string | null | undefined, data: Date): WynikPrzepisow {
  if (!woj) return { status: "brak_reguly", powod: "brak lokalizacji – nie sprawdzono przepisów antysmogowych", regula: null };
  const r = regulaDlaRegionu(wiersze, woj, gmina, data);
  if (!r || trescPusta(r.tresc)) return { status: "brak_reguly", powod: "brak reguły antysmogowej dla regionu (do uzupełnienia)", regula: r };
  const t = r.tresc;
  const zrodlo = zrodloReguly(r);
  if (t.zakazaneKategorie.includes(u.kategoria)) return { status: "niedozwolone", powod: `zakaz dla tej kategorii urządzeń (${zrodlo})`, regula: r };
  const zakazane = (paliwaKategorii[u.kategoria] ?? []).filter((p) => t.zakazanePaliwa.includes(p));
  if (zakazane.length) return { status: "niedozwolone", powod: `zakaz paliwa: ${zakazane.map((p) => etykietyPaliw[p]).join(", ")} (${zrodlo})`, regula: r };
  if (t.wymagaEkoprojektu && naPaliwoStale(u.kategoria)) {
    if (u.ekoprojekt === "nie") return { status: "niedozwolone", powod: `urządzenie nie spełnia ekoprojektu wymaganego w regionie (${zrodlo})`, regula: r };
    if (u.ekoprojekt !== "tak") return { status: "do_weryfikacji", powod: `region wymaga ekoprojektu – zgodność urządzenia do weryfikacji (${zrodlo})`, regula: r };
  }
  return { status: "dozwolone", powod: `brak zakazu w regionie (${zrodlo})`, regula: r };
}

export const niedozwolone = (w: WynikPrzepisow) => w.status === "niedozwolone";
