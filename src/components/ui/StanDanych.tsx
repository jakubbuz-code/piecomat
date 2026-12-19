/**
 * Język stanów danych – wygląd pokazuje uczciwość liczb:
 * - <Wartosc>        liczba z jednostką (tabular-nums, jednostka mniejsza w kolorze pomocniczym); null → „do weryfikacji”
 * - <Szacunek>       „≈ wartość” w kolorze pomocniczym, opcjonalnie z przypisem źródła
 * - <DoWeryfikacji>  (z Odznaka) etykieta albo wartość z przerywanym podkreśleniem
 * - <Przypis>        znacznik źródła w indeksie górnym, po najechaniu / dotknięciu: źródło i data
 * - <DemoOznaczenie> kreskowanie tła całej karty + jedno słowo „demo” w rogu
 * Komponenty serwerowe (bez stanu) – działają w RSC i w komponentach klienckich.
 */
import { DoWeryfikacji } from "./Odznaka";
import { Ikona } from "./Ikona";

export { DoWeryfikacji };

const formatLiczby = new Map<number, Intl.NumberFormat>();
function nf(miejsca: number) {
  let f = formatLiczby.get(miejsca);
  if (!f) {
    f = new Intl.NumberFormat("pl-PL", { maximumFractionDigits: miejsca, minimumFractionDigits: 0 });
    formatLiczby.set(miejsca, f);
  }
  return f;
}

/** Liczba po polsku: przecinek dziesiętny, twarda spacja tysięcy (także dla 4 cyfr: „8 630”). */
export function liczbaPl(v: number, miejsca = 1): string {
  const t = nf(miejsca).format(v);
  // Intl w pl-PL nie grupuje liczb 4-cyfrowych – w danych technicznych i cenach grupujemy zawsze.
  return t.replace(/^(-?\d)(\d{3})(?=$|,)/, "$1 $2").replace(/\s/g, " ");
}

/** „stan na 11.12.2026” */
export function stanNa(d: string | Date): string {
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return String(d);
  return `stan na ${dt.toLocaleDateString("pl-PL", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Warsaw" })}`;
}

export interface ZrodloDanych {
  /** Np. „karta producenta”, „cennik sklepu X”, „KOBiZE 2025”. */
  zrodlo: string;
  /** Data pobrania / stan danych (ISO lub Date). */
  data?: string | Date;
  /** Link do źródła (opcjonalny). */
  href?: string;
}

/**
 * Przypis źródła – mały znacznik w indeksie górnym; po najechaniu, fokusie lub dotknięciu pokazuje źródło i datę.
 * `numer` – wyświetlany znak (domyślnie „i”; w tabelach z wieloma źródłami podaj 1, 2, 3…).
 */
export function Przypis({ zrodlo, data, href, numer }: ZrodloDanych & { numer?: number | string }) {
  const opis = `Źródło: ${zrodlo}${data ? ` · ${stanNa(data)}` : ""}`;
  return (
    <span className="group/przypis relative inline-block align-super text-[0.65em] leading-none">
      <button
        type="button"
        className="ml-0.5 inline-flex min-h-4 min-w-4 cursor-help items-center justify-center rounded-full border border-ramka-pola/70 bg-white px-1 font-sans font-semibold text-pomocniczy hover:border-granat hover:text-granat"
        aria-label={opis}
      >
        {numer ?? "i"}
      </button>
      <span
        role="tooltip"
        className="invisible absolute bottom-full left-1/2 z-30 mb-1.5 w-max max-w-64 -translate-x-1/2 rounded-lg border border-ramka bg-white px-3 py-2 text-left text-xs leading-snug font-normal whitespace-normal text-granat opacity-0 shadow-[0_8px_24px_rgb(20_26_38/0.12)] transition-opacity group-focus-within/przypis:visible group-focus-within/przypis:opacity-100 group-hover/przypis:visible group-hover/przypis:opacity-100"
      >
        <span className="font-semibold">Źródło:</span> {href ? <a href={href} className="link" rel="noopener noreferrer" target="_blank">{zrodlo}</a> : zrodlo}
        {data && <span className="block text-pomocniczy">{stanNa(data)}</span>}
      </span>
    </span>
  );
}

type Rozmiar = "zwykly" | "duzy" | "ogromny";
const rozmiarWartosci: Record<Rozmiar, string> = {
  zwykly: "",
  duzy: "font-naglowek text-3xl font-bold leading-none",
  ogromny: "font-naglowek text-5xl font-bold leading-none md:text-[4.5rem]",
};

export interface WartoscProps {
  /** Liczba lub gotowy tekst. null/undefined/NaN → stan „do weryfikacji” (nigdy zero). */
  wartosc: number | string | null | undefined;
  /** Np. „kW”, „m²”, „zł”, „lat”. Składana mniejszym krojem w kolorze pomocniczym. */
  jednostka?: string;
  /** Miejsca po przecinku (domyślnie 1). */
  miejsca?: number;
  /** Krój o stałej szerokości (tabliczki). Domyślnie Inter z cyframi tabelarycznymi. */
  mono?: boolean;
  /** Wartość szacunkowa – dostaje „≈” i kolor pomocniczy. */
  szacunek?: boolean;
  /** Źródło liczby – dokłada <Przypis>. */
  zrodlo?: ZrodloDanych;
  /** Tekst zamiast liczby, gdy brak danych (domyślnie „do weryfikacji”). */
  gdyBrak?: string;
  /** Wielkość: zwykly (dziedziczy), duzy, ogromny (moc w Karcie domu). */
  rozmiar?: Rozmiar;
  className?: string;
}

/** Liczba techniczna z jednostką. Przykład: <Wartosc wartosc={10.8} jednostka="kW" rozmiar="ogromny" />. */
export function Wartosc({ wartosc, jednostka, miejsca = 1, mono = false, szacunek = false, zrodlo, gdyBrak, rozmiar = "zwykly", className = "" }: WartoscProps) {
  const brak = wartosc == null || wartosc === "" || (typeof wartosc === "number" && Number.isNaN(wartosc));
  if (brak) {
    return (
      <span className={`liczba text-pomocniczy ${className}`} data-stan="do-weryfikacji">
        <span aria-hidden="true">—</span> <DoWeryfikacji>{gdyBrak ?? "do weryfikacji"}</DoWeryfikacji>
      </span>
    );
  }
  const tekst = typeof wartosc === "number" ? liczbaPl(wartosc, miejsca) : wartosc;
  return (
    <span className={`liczba whitespace-nowrap ${mono ? "liczba-mono" : ""} ${rozmiarWartosci[rozmiar]} ${szacunek ? "text-pomocniczy" : ""} ${className}`} data-stan={szacunek ? "szacunek" : "wartosc"}>
      {szacunek && <span title="wartość szacunkowa">≈&nbsp;</span>}
      {tekst}
      {jednostka && <span className={`font-sans font-medium text-pomocniczy ${rozmiar === "zwykly" ? "text-[0.85em]" : "text-[0.4em]"}`}>{" "}{jednostka}</span>}
      {szacunek && <span className="sr-only"> (szacunek)</span>}
      {zrodlo && <Przypis {...zrodlo} />}
    </span>
  );
}

/** Szacunek: <Szacunek zrodlo={{ zrodlo: "kalkulator Piecomatu", data: "2026-12-11" }}>2 300 zł</Szacunek> lub z liczbą przez <Wartosc szacunek>. */
export function Szacunek({ children, zrodlo, data, href, className = "" }: { children: React.ReactNode; className?: string } & Partial<ZrodloDanych>) {
  return (
    <span className={`liczba text-pomocniczy ${className}`} data-stan="szacunek">
      <span title="wartość szacunkowa">≈&nbsp;</span>
      {children}
      <span className="sr-only"> (szacunek)</span>
      {zrodlo && <Przypis zrodlo={zrodlo} data={data} href={href} />}
    </span>
  );
}

/**
 * Oznaczenie danych pokazowych: ukośne kreskowanie tła + słowo „demo” w rogu.
 * Owiń całą kartę: <DemoOznaczenie demo={produkt.demo} className="karta p-5">…</DemoOznaczenie>.
 * Gdy demo=false renderuje zwykły kontener (bez oznaczeń) – można używać bezwarunkowo.
 */
export function DemoOznaczenie({
  demo = true,
  children,
  className = "",
  jako: Element = "div",
  etykieta = "demo",
}: {
  demo?: boolean;
  children: React.ReactNode;
  className?: string;
  jako?: "div" | "section" | "article" | "li" | "span";
  etykieta?: string;
}) {
  if (!demo) return <Element className={className}>{children}</Element>;
  return (
    <Element className={`demo-kreskowanie relative ${className}`} data-demo="">
      <span
        className="pointer-events-none absolute top-0 right-0 z-10 rounded-tr-[inherit] rounded-bl-md border-b border-l border-dashed border-ramka-pola bg-white/90 px-1.5 text-xs leading-5 font-medium text-pomocniczy lowercase"
        title="Dane pokazowe (fikcyjne) – do oceny wyglądu i działania"
      >
        {etykieta}
      </span>
      {children}
    </Element>
  );
}

/** Stała stopka sekcji z danymi: „Skąd te liczby” (href – strona z założeniami, np. /porownaj/zrodla-ciepla). */
export function SkadTeLiczby({ href, children }: { href: string; children?: React.ReactNode }) {
  return (
    <p className="mt-3 flex items-start gap-1.5 text-sm text-pomocniczy">
      <Ikona nazwa="info" className="mt-[0.2em] h-4 w-4 shrink-0" />
      <span>{children ?? "Liczby z kart producentów, cenników sklepów i założeń kalkulatora."} <a href={href} className="link">Skąd te liczby</a></span>
    </p>
  );
}
