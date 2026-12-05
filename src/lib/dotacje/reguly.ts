/**
 * Dotacje – program Czyste Powietrze (sekcja 10). Czyste funkcje bez bazy, testowalne.
 *
 * Reguły trzymamy w jednej wersjonowanej tabeli (RegulaDotacji.dane – struktura poniżej, typowana zod-em).
 * Wszystkie liczby są domyślnie puste (null) – do uzupełnienia z dokumentów NFOŚiGW. Nie wpisujemy ich z pamięci.
 *
 * Reguły zakodowane na stałe (tylko te, które podaje specyfikacja):
 *  - kotły gazowe nie są wspierane,
 *  - od 1.01.2027 program nie wspiera ogrzewania elektrycznego innego niż pompy ciepła,
 *  - zestaw bez montażu – kwalifikowalność według flagi w regule, domyślnie „nie”.
 */
import { z } from "zod";
import { DO_WERYFIKACJI } from "@/lib/format";
import type { TakNie } from "@/lib/typy";

export const PROGRAM = "Czyste Powietrze";
export const DO_UZUPELNIENIA = "do uzupełnienia z dokumentów NFOŚiGW";

/** Kategorie kotłów gazowych – niewspierane (specyfikacja, sekcja 10). */
export const KATEGORIE_GAZOWE = ["kociol-gazowy"] as const;
/** Ogrzewanie elektryczne inne niż pompy ciepła – niewspierane od DATA_BEZ_ELEKTRYCZNEGO (specyfikacja, sekcja 10). */
export const KATEGORIE_ELEKTRYCZNE_NIE_POMPY = ["ogrzewanie-elektryczne"] as const;
/** Pierwszy dzień (czas polski), od którego program nie wspiera ogrzewania elektrycznego innego niż pompy ciepła. */
export const DATA_BEZ_ELEKTRYCZNEGO = "2027-01-01";

export const poziomy = ["podstawowy", "podwyzszony", "najwyzszy"] as const;
export type PoziomDotacji = (typeof poziomy)[number];
export const etykietyPoziomow: Record<PoziomDotacji, string> = { podstawowy: "podstawowy", podwyzszony: "podwyższony", najwyzszy: "najwyższy" };

export type Gospodarstwo = "jednoosobowe" | "wieloosobowe";

const liczba = z.number().finite().nonnegative().nullable().default(null);
const procent = z.number().finite().min(0).max(100).nullable().default(null);

const ProgPoziomu = z.object({
  /** Maksymalny dochód na osobę (zł miesięcznie) w gospodarstwie wieloosobowym. */
  maksDochodWieloosobowe: liczba,
  /** Maksymalny dochód (zł miesięcznie) w gospodarstwie jednoosobowym. */
  maksDochodJednoosobowe: liczba,
});

const KwotaPoziomu = z.object({
  /** Maksymalna kwota dotacji (zł) dla kategorii źródła na danym poziomie. */
  kwotaMax: liczba,
  /** Intensywność dofinansowania (% kosztów kwalifikowanych). */
  procentKosztow: procent,
});

const KwotyKategorii = z.object({
  podstawowy: KwotaPoziomu.prefault({}),
  podwyzszony: KwotaPoziomu.prefault({}),
  najwyzszy: KwotaPoziomu.prefault({}),
});

export const DaneRegulyDotacji = z.object({
  progi: z.object({
    podstawowy: ProgPoziomu.prefault({}),
    podwyzszony: ProgPoziomu.prefault({}),
    najwyzszy: ProgPoziomu.prefault({}),
  }).prefault({}),
  /** Kwoty maksymalne per kategoria źródła (slug kategorii produktu). Brak wpisu = brak kwot (do uzupełnienia). */
  kwoty: z.record(z.string().min(1).max(80), KwotyKategorii).default({}),
  /** Kategorie, dla których program wymaga urządzenia z listy ZUM. */
  wymagaListyZum: z.array(z.string().min(1).max(80)).default([]),
  /** Czy zestaw bez montażu jest kwalifikowalny (specyfikacja: domyślnie „nie”). */
  zestawBezMontazuKwalifikowany: z.boolean().default(false),
  inneWymagania: z.string().max(4000).nullable().default(null),
  zrodloUrl: z.url({ protocol: /^https?$/ }).max(500).nullable().default(null),
});
export type DaneRegulyDotacji = z.infer<typeof DaneRegulyDotacji>;

/** Pusta reguła: wszystkie liczby null, flaga bez montażu = „nie”. */
export const pustaRegula = (): DaneRegulyDotacji => DaneRegulyDotacji.parse({});

/** Odczyt JSON z bazy: niepoprawna treść = pusta reguła (nic nie wymyślamy). */
export function parsujDaneReguly(json: unknown): DaneRegulyDotacji {
  const w = DaneRegulyDotacji.safeParse(json ?? {});
  return w.success ? w.data : pustaRegula();
}

export interface RegulaDotacjiWiersz {
  id?: string;
  wersja: number;
  dane: DaneRegulyDotacji;
  obowiazujeOd: Date | null;
  obowiazujeDo: Date | null;
  zatwierdzil?: string | null;
  demo?: boolean;
}

/** Reguła obowiązująca w danym dniu: najwyższa wersja, której okres obejmuje datę (obowiazujeDo – wyłącznie). */
export function regulaNaDzien(reguly: RegulaDotacjiWiersz[], data: Date): RegulaDotacjiWiersz | null {
  const t = data.getTime();
  return (
    reguly
      .filter((r) => (r.obowiazujeOd == null || r.obowiazujeOd.getTime() <= t) && (r.obowiazujeDo == null || t < r.obowiazujeDo.getTime()))
      .sort((a, b) => b.wersja - a.wersja)[0] ?? null
  );
}

/** Dzień w czasie polskim (RRRR-MM-DD) – daty programu liczymy według kalendarza w Polsce. */
export function dzienPL(d: Date): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Warsaw", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

export interface DaneSzacunku {
  /** Slug kategorii produktu. */
  kategoria: string;
  /** Dzień, na który liczymy (zwykle dziś). */
  data: Date;
  /** Czy zestaw obejmuje montaż. */
  zMontazem: boolean;
  /** Status listy ZUM urządzenia (gdy znany). */
  listaZum?: TakNie;
  /** Poziom dofinansowania, gdy już ustalony; inaczej ustalamy z dochodu. */
  poziom?: PoziomDotacji | null;
  /** Dochód (zł miesięcznie, na osobę w gospodarstwie wieloosobowym). */
  dochodNaOsobe?: number | null;
  gospodarstwo?: Gospodarstwo | null;
  /** Koszt zestawu (zł) – górna granica dotacji i podstawa intensywności. */
  koszt?: number | null;
}

export type StatusDotacji = "szacunek" | "do_weryfikacji" | "niekwalifikowane";

export interface SzacunekDotacji {
  status: StatusDotacji;
  /** Kwota szacunku (zł) albo null. Liczba tylko przy statusie „szacunek”. */
  kwota: number | null;
  /** Opis dla klienta: „do weryfikacji: …” / „niekwalifikowane: …” / „szacunek …”. */
  powod: string;
  poziom: PoziomDotacji | null;
  wersja: number | null;
  demo: boolean;
}

const wynik = (status: StatusDotacji, powod: string, r: RegulaDotacjiWiersz | null, poziom: PoziomDotacji | null = null, kwota: number | null = null): SzacunekDotacji => ({
  status,
  kwota: status === "szacunek" ? kwota : null,
  powod: status === "niekwalifikowane" ? `niekwalifikowane: ${powod}` : status === "do_weryfikacji" ? `${DO_WERYFIKACJI}: ${powod}` : powod,
  poziom,
  wersja: r?.wersja ?? null,
  demo: r?.demo ?? false,
});

/** Poziom z dochodu: od najwyższego (najniższy próg). Brak progu → null z powodem. */
export function poziomZDochodu(dane: DaneRegulyDotacji, dochod: number, gospodarstwo: Gospodarstwo): { poziom: PoziomDotacji | null; powod?: string; ponadProgami?: boolean } {
  const pole = gospodarstwo === "jednoosobowe" ? "maksDochodJednoosobowe" : "maksDochodWieloosobowe";
  for (const p of ["najwyzszy", "podwyzszony", "podstawowy"] as const) {
    const prog = dane.progi[p][pole];
    if (prog == null) return { poziom: null, powod: `próg dochodowy (poziom ${etykietyPoziomow[p]}, gospodarstwo ${gospodarstwo}) ${DO_UZUPELNIENIA}` };
    if (dochod <= prog) return { poziom: p };
  }
  return { poziom: null, ponadProgami: true };
}

/**
 * Szacunek dotacji Czyste Powietrze. Zwraca kwotę tylko wtedy, gdy wszystkie potrzebne wartości są w regule;
 * w przeciwnym razie null z powodem „do weryfikacji” albo „niekwalifikowane: …”.
 */
export function szacunekDotacji(regula: RegulaDotacjiWiersz | null, d: DaneSzacunku): SzacunekDotacji {
  if ((KATEGORIE_GAZOWE as readonly string[]).includes(d.kategoria)) {
    return wynik("niekwalifikowane", "kotły gazowe nie są wspierane w programie Czyste Powietrze", regula);
  }
  if ((KATEGORIE_ELEKTRYCZNE_NIE_POMPY as readonly string[]).includes(d.kategoria) && dzienPL(d.data) >= DATA_BEZ_ELEKTRYCZNEGO) {
    return wynik("niekwalifikowane", "od 1.01.2027 program nie wspiera ogrzewania elektrycznego innego niż pompy ciepła", regula);
  }
  const bezMontazuOk = regula?.dane.zestawBezMontazuKwalifikowany ?? false;
  if (!d.zMontazem && !bezMontazuOk) return wynik("niekwalifikowane", "zestaw bez montażu nie kwalifikuje się do dotacji", regula);
  if (!regula) return wynik("do_weryfikacji", `brak obowiązujących reguł programu – ${DO_UZUPELNIENIA}`, null);

  const r = regula.dane;
  if (r.wymagaListyZum.includes(d.kategoria)) {
    if (d.listaZum === "nie") return wynik("niekwalifikowane", "urządzenie spoza listy ZUM, a program jej wymaga dla tej kategorii", regula);
    if (d.listaZum !== "tak") return wynik("do_weryfikacji", "status urządzenia na liście ZUM", regula);
  }

  let poziom = d.poziom ?? null;
  if (!poziom) {
    if (d.dochodNaOsobe == null || !d.gospodarstwo) return wynik("do_weryfikacji", "poziom dofinansowania zależy od dochodu gospodarstwa", regula);
    const p = poziomZDochodu(r, d.dochodNaOsobe, d.gospodarstwo);
    if (p.ponadProgami) return wynik("niekwalifikowane", "dochód powyżej progów programu", regula);
    if (!p.poziom) return wynik("do_weryfikacji", p.powod ?? DO_UZUPELNIENIA, regula);
    poziom = p.poziom;
  }

  const k = r.kwoty[d.kategoria]?.[poziom];
  if (k?.kwotaMax == null) return wynik("do_weryfikacji", `kwota maksymalna (poziom ${etykietyPoziomow[poziom]}) ${DO_UZUPELNIENIA}`, regula, poziom);

  let kwota = k.kwotaMax;
  if (d.koszt != null) {
    if (k.procentKosztow != null) kwota = Math.min(kwota, (d.koszt * k.procentKosztow) / 100);
    kwota = Math.min(kwota, d.koszt);
  }
  return wynik("szacunek", `szacunek wg reguł programu (wersja ${regula.wersja}, poziom ${etykietyPoziomow[poziom]})`, regula, poziom, Math.floor(kwota));
}

/** Krótka etykieta do wiersza „Szacunek dotacji”, gdy nie ma kwoty. */
export const etykietaDotacji = (s: SzacunekDotacji): string =>
  s.status === "niekwalifikowane" ? "niekwalifikowane" : s.status === "do_weryfikacji" ? DO_WERYFIKACJI : s.kwota == null ? DO_WERYFIKACJI : "";
