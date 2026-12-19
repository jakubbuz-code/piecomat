/**
 * Tabliczka znamionowa – karta domu lub urządzenia w stylu tabliczki z danymi technicznymi:
 * wiersze parametr – wartość – jednostka, cyfry o stałej szerokości, numer identyfikacyjny i data.
 * Czysty komponent (bez pobierania danych, bez stanu). Brak wartości = „do weryfikacji”, nigdy zero.
 */
import { Odznaka } from "@/components/ui/Odznaka";
import { Przypis, Wartosc, liczbaPl, stanNa, type ZrodloDanych } from "@/components/ui/StanDanych";
import { koloryTechnologii, nazwyTechnologii, type KluczTechnologiiWizualnej } from "./tokeny";

export interface WierszTabliczki {
  parametr: string;
  /** null/undefined = „do weryfikacji”. Tekst wyświetlany bez zmian. */
  wartosc: number | string | null | undefined;
  jednostka?: string | null;
  /** Miejsca po przecinku dla liczb (domyślnie 1). */
  miejsca?: number;
  szacunek?: boolean;
  zrodlo?: ZrodloDanych;
  /** Krótka uwaga pod wierszem (np. „wg karty producenta”). */
  uwaga?: string;
}

export interface WartoscGlownaTabliczki {
  etykieta: string;
  wartosc: number | null;
  jednostka: string;
  szacunek?: boolean;
  /** Niepewność (np. moc domu 9,6–12 kW). */
  zakres?: { min: number | null; max: number | null };
  zrodlo?: ZrodloDanych;
}

export interface TabliczkaZnamionowaProps {
  /** dom – ciemna tabliczka (Karta domu); urzadzenie – jasna. */
  rodzaj?: "dom" | "urzadzenie";
  /** Nadpisuje kolorystykę wynikającą z rodzaju. */
  wariant?: "ciemna" | "jasna";
  tytul: string;
  /** Np. producent albo „Twój dom”. */
  podtytul?: string;
  /** Numer identyfikacyjny, np. „PCM-2026-0412”. */
  numer?: string;
  /** Data wystawienia / stanu danych. */
  data?: string | Date;
  technologia?: KluczTechnologiiWizualnej | null;
  glowna?: WartoscGlownaTabliczki;
  wiersze: WierszTabliczki[];
  /** Małe pieczątki w rogu (obrys), np. ["Lista ZUM"]. */
  pieczatki?: string[];
  stopka?: React.ReactNode;
  /** Miejsce na przyciski / linki pod danymi. */
  children?: React.ReactNode;
  demo?: boolean;
  /** Tag nagłówka tytułu (domyślnie h2). */
  poziomNaglowka?: "h2" | "h3" | "p";
  className?: string;
}

export function TabliczkaZnamionowa({
  rodzaj = "urzadzenie",
  wariant,
  tytul,
  podtytul,
  numer,
  data,
  technologia,
  glowna,
  wiersze,
  pieczatki = [],
  stopka,
  children,
  demo = false,
  poziomNaglowka: Naglowek = "h2",
  className = "",
}: TabliczkaZnamionowaProps) {
  const ciemna = (wariant ?? (rodzaj === "dom" ? "ciemna" : "jasna")) === "ciemna";
  const zakres = glowna?.zakres && glowna.zakres.min != null && glowna.zakres.max != null ? glowna.zakres : null;

  return (
    <section
      className={`tabliczka relative overflow-hidden rounded-karta p-5 md:p-6 ${ciemna ? "tabliczka-ciemna bg-granat text-biel" : "border border-ramka bg-white text-granat"} ${demo ? "demo-kreskowanie" : ""} ${className}`}
      data-demo={demo ? "" : undefined}
      aria-label={tytul}
    >
      {/* Wewnętrzna ramka odsunięta o 6 px – efekt grawerowanej plakietki. */}
      <span aria-hidden="true" className={`pointer-events-none absolute inset-1.5 rounded-[11px] border ${ciemna ? "border-white/12" : "border-ramka/80"}`} />

      <header className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={`text-xs font-semibold tracking-[0.12em] uppercase ${ciemna ? "text-biel/70" : "text-pomocniczy"}`}>
            {technologia && <span className="mr-1.5 inline-block h-2 w-2 rounded-[2px] align-middle" style={{ background: koloryTechnologii[technologia] }} aria-hidden="true" />}
            {technologia ? nazwyTechnologii[technologia] : rodzaj === "dom" ? "Karta domu" : "Dane techniczne"}
          </p>
          <Naglowek className={`mt-1 font-naglowek text-xl leading-tight font-bold ${ciemna ? "text-biel" : "text-granat"}`}>{tytul}</Naglowek>
          {podtytul && <p className={`text-sm ${ciemna ? "text-biel/70" : "text-pomocniczy"}`}>{podtytul}</p>}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5 pt-0.5">
          {demo && <Odznaka rodzaj="demo">demo</Odznaka>}
          {pieczatki.map((p) => (
            <span key={p} className={`rounded-[4px] border px-1.5 text-[0.6875rem] leading-5 font-semibold tracking-[0.06em] uppercase ${ciemna ? "border-biel/50 text-biel" : "border-granat/55 text-granat"}`}>{p}</span>
          ))}
        </div>
      </header>

      {glowna && (
        <div className={`relative mt-4 border-t pt-4 ${ciemna ? "border-white/15" : "border-ramka"}`}>
          <p className={`text-sm ${ciemna ? "text-biel/75" : "text-pomocniczy"}`}>{glowna.etykieta}</p>
          <p className="mt-1">
            <Wartosc wartosc={glowna.wartosc} jednostka={glowna.jednostka} rozmiar="ogromny" zrodlo={glowna.zrodlo} />
          </p>
          {(zakres || glowna.szacunek) && glowna.wartosc != null && (
            <p className={`liczba mt-2 text-sm ${ciemna ? "text-biel/75" : "text-pomocniczy"}`}>
              {glowna.szacunek && "szacunek"}
              {zakres && <>{glowna.szacunek ? ": " : ""}od {liczbaPl(zakres.min!)} do {liczbaPl(zakres.max!)} {glowna.jednostka}</>}
            </p>
          )}
        </div>
      )}

      <dl className={`relative mt-4 border-t text-[0.95rem] ${ciemna ? "border-white/15" : "border-ramka"}`}>
        {wiersze.map((w) => {
          const brak = w.wartosc == null || w.wartosc === "";
          const tekst = typeof w.wartosc === "number" ? liczbaPl(w.wartosc, w.miejsca ?? 1) : w.wartosc;
          // Krój o stałej szerokości tylko dla liczb (np. „3,2–12,5”), słowa zostają w kroju tekstowym.
          const liczbowa = typeof w.wartosc === "number" || /^[\d\s\u00a0,.–\-+/×x]+$/.test(String(w.wartosc ?? ""));
          return (
            <div key={w.parametr} className={`grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 border-b border-dashed py-2 ${ciemna ? "border-white/15" : "border-ramka"}`}>
              <dt className={ciemna ? "text-biel/75" : "text-pomocniczy"}>{w.parametr}</dt>
              <dd className="text-right">
                {brak ? (
                  <span className={`text-sm do-weryfikacji ${ciemna ? "text-biel/80" : "text-weryfikacja-tekst"}`}>do weryfikacji</span>
                ) : (
                  <span className={`${liczbowa ? "liczba-mono" : "liczba"} font-medium whitespace-nowrap ${w.szacunek ? (ciemna ? "text-biel/80" : "text-pomocniczy") : ""}`}>
                    {w.szacunek && "≈ "}
                    {tekst}
                    {w.jednostka && <span className={`font-sans text-[0.85em] ${ciemna ? "text-biel/70" : "text-pomocniczy"}`}>{" "}{w.jednostka}</span>}
                    {w.zrodlo && <Przypis {...w.zrodlo} />}
                  </span>
                )}
                {w.uwaga && <span className={`block text-xs ${ciemna ? "text-biel/65" : "text-pomocniczy"}`}>{w.uwaga}</span>}
              </dd>
            </div>
          );
        })}
      </dl>

      {children && <div className="relative mt-5">{children}</div>}

      {(stopka || numer || data) && (
        <footer className={`relative mt-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-xs ${ciemna ? "text-biel/65" : "text-pomocniczy"}`}>
          {stopka && <span className="max-w-[40ch]">{stopka}</span>}
          {(numer || data) && (
            <span className="liczba-mono ml-auto whitespace-nowrap">
              {numer && <>nr {numer}</>}
              {numer && data && " · "}
              {data && stanNa(data).replace("stan na ", "")}
            </span>
          )}
        </footer>
      )}
    </section>
  );
}
