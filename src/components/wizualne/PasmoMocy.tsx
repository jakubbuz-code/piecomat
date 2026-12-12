/**
 * Pasmo mocy – zapotrzebowanie domu (kW, z niepewnością min–max) na tle zakresów pracy urządzeń (min–max modulacji
 * z karty producenta). Od razu widać, który model trafia w dom, który jest za mały, a który przewymiarowany.
 *
 * Czysty komponent: same propsy, bez pobierania danych i bez stanu (działa w RSC i w komponentach klienckich).
 * Nie zgaduje danych: brak zakresu modulacji = belka-punkt z adnotacją „zakres do weryfikacji”;
 * brak zapotrzebowania = brak oceny dopasowania.
 */
import { DoWeryfikacji } from "@/components/ui/Odznaka";
import { liczbaPl } from "@/components/ui/StanDanych";
import { koloryTechnologii, kolory, type KluczTechnologiiWizualnej } from "./tokeny";

export interface ZapotrzebowanieMocy {
  /** Dolna granica szacunku (kW). */
  min: number | null;
  /** Górna granica szacunku (kW). */
  max: number | null;
  /** Wartość środkowa do podpisu (kW); domyślnie średnia z min i max. */
  wartosc?: number | null;
}

export interface ModelWPasmie {
  id: string;
  nazwa: string;
  /** Technologia – kolor belki z jednego systemu kolorów (tokeny.ts). */
  technologia?: KluczTechnologiiWizualnej | null;
  /** Minimalna moc modulacji (kW) z karty producenta; null = brak danych. */
  mocMin: number | null;
  /** Maksymalna / nominalna moc (kW) z karty producenta; null = brak danych. */
  mocMax: number | null;
  /** Link do karty modelu. */
  href?: string;
  /** Dane pokazowe. */
  demo?: boolean;
  /** Dodatkowy podpis pod nazwą (np. producent, „3 oferty”). */
  podpis?: string;
}

export type Dopasowanie = "pasuje" | "na-granicy" | "za-mala" | "przewymiarowana" | "brak-danych" | "bez-oceny";

export const opisDopasowania: Record<Dopasowanie, string> = {
  pasuje: "pokrywa zapotrzebowanie",
  "na-granicy": "na granicy zapotrzebowania",
  "za-mala": "za mała moc",
  przewymiarowana: "przewymiarowana (minimum powyżej potrzeb)",
  "brak-danych": "zakres do weryfikacji",
  "bez-oceny": "",
};

/** Zakres modelu jako [od, do]; gdy znana tylko jedna wartość – punkt. null gdy brak obu. */
export function zakresModelu(m: Pick<ModelWPasmie, "mocMin" | "mocMax">): [number, number] | null {
  const a = m.mocMin ?? m.mocMax;
  const b = m.mocMax ?? m.mocMin;
  if (a == null || b == null) return null;
  return a <= b ? [a, b] : [b, a];
}

/** Zakres zapotrzebowania jako [od, do]; gdy znana jedna granica – punkt. */
export function zakresZapotrzebowania(z: ZapotrzebowanieMocy | null | undefined): [number, number] | null {
  if (!z) return null;
  const a = z.min ?? z.max ?? z.wartosc ?? null;
  const b = z.max ?? z.min ?? z.wartosc ?? null;
  if (a == null || b == null) return null;
  return a <= b ? [a, b] : [b, a];
}

/**
 * Ocena dopasowania – czysta logika przedziałów, bez współczynników:
 * - za-mala: maks. moc modelu poniżej dolnej granicy zapotrzebowania,
 * - przewymiarowana: minimalna moc modelu powyżej górnej granicy zapotrzebowania,
 * - pasuje: maks. moc modelu sięga górnej granicy zapotrzebowania,
 * - na-granicy: maks. moc modelu wewnątrz pasma zapotrzebowania.
 */
export function ocenDopasowanie(m: Pick<ModelWPasmie, "mocMin" | "mocMax">, z: ZapotrzebowanieMocy | null | undefined): Dopasowanie {
  const zm = zakresModelu(m);
  if (!zm) return "brak-danych";
  const zz = zakresZapotrzebowania(z);
  if (!zz) return "bez-oceny";
  const [od, doo] = zm;
  if (doo < zz[0]) return "za-mala";
  if (m.mocMin != null && m.mocMax != null && od > zz[1]) return "przewymiarowana";
  if (doo >= zz[1]) return "pasuje";
  return "na-granicy";
}

/** „Ładny” krok osi i zakres. */
export function osMocy(wartosci: number[], zakres?: [number, number]): { od: number; do: number; krok: number; podzialki: number[] } {
  let od = zakres?.[0] ?? 0;
  const maks = zakres?.[1] ?? Math.max(5, ...wartosci) * 1.1;
  const surowyKrok = (maks - od) / 5;
  const krok = [1, 2, 2.5, 5, 10, 20, 25, 50].find((k) => k >= surowyKrok) ?? 50;
  od = Math.floor(od / krok) * krok;
  const doo = zakres?.[1] ?? Math.ceil(maks / krok) * krok;
  const podzialki: number[] = [];
  for (let v = od; v <= doo + 1e-9; v += krok) podzialki.push(Math.round(v * 100) / 100);
  return { od, do: doo, krok, podzialki };
}

export interface PasmoMocyProps {
  zapotrzebowanie: ZapotrzebowanieMocy | null;
  modele: ModelWPasmie[];
  /** Zakres osi [od, do] w kW; domyślnie 0 – największa wartość + 10%. */
  zakres?: [number, number];
  /** Nagłówek nad wykresem (np. „Które modele trafiają w Twój dom”). */
  tytul?: React.ReactNode;
  /** Podpis pasma (domyślnie „Twój dom”). */
  podpisDomu?: string;
  /** Pokaż najpierw pasujące (domyślnie true). */
  sortuj?: boolean;
  /** Pokaż legendę i objaśnienie (domyślnie true). */
  legenda?: boolean;
  className?: string;
}

const kolejnosc: Record<Dopasowanie, number> = { pasuje: 0, "na-granicy": 1, "bez-oceny": 2, przewymiarowana: 3, "za-mala": 4, "brak-danych": 5 };

export function PasmoMocy({ zapotrzebowanie, modele, zakres, tytul, podpisDomu = "Twój dom", sortuj = true, legenda = true, className = "" }: PasmoMocyProps) {
  const zz = zakresZapotrzebowania(zapotrzebowanie);
  const wszystkie = [...modele.flatMap((m) => [m.mocMin, m.mocMax]), zz?.[0], zz?.[1]].filter((v): v is number => v != null);
  const os = osMocy(wszystkie, zakres);
  const proc = (v: number) => `${(((Math.min(Math.max(v, os.od), os.do) - os.od) / (os.do - os.od)) * 100).toFixed(3)}%`;
  const szer = (a: number, b: number) => `${(((Math.min(b, os.do) - Math.max(a, os.od)) / (os.do - os.od)) * 100).toFixed(3)}%`;

  const wiersze = modele.map((m) => ({ m, z: zakresModelu(m), d: ocenDopasowanie(m, zapotrzebowanie) }));
  if (sortuj) wiersze.sort((a, b) => kolejnosc[a.d] - kolejnosc[b.d]);
  const ilePasuje = wiersze.filter((w) => w.d === "pasuje").length;
  const srodek = zapotrzebowanie?.wartosc ?? (zz ? (zz[0] + zz[1]) / 2 : null);
  const opisDomu = zz ? (zz[0] === zz[1] ? `${liczbaPl(zz[0])} kW` : `${liczbaPl(zz[0])}–${liczbaPl(zz[1])} kW`) : null;

  // Pasmo domu: tło pomarańczowe 18% + krawędzie – jedyny akcent „płomienia” (moc/ciepło).
  const pasmo = zz && (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-y-0 rounded-[3px] border-x-2 md:-top-2.5 md:-bottom-2.5 border-dashed transition-[left,width] duration-200 ease-out"
      style={{ left: proc(zz[0]), width: zz[0] === zz[1] ? "2px" : szer(zz[0], zz[1]), background: `${kolory.plomien}2E`, borderColor: kolory.plomien }}
    />
  );

  return (
    <figure className={`karta p-4 md:p-6 ${className}`} data-pasmo-mocy="">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        {tytul && <span className="font-naglowek text-lg font-bold">{tytul}</span>}
        <span className="text-sm text-pomocniczy">
          {zz ? (
            <>
              {podpisDomu}: <strong className="liczba font-semibold text-granat">{opisDomu}</strong>
              {modele.length > 0 && <> · pokrywa {ilePasuje} z {modele.length} {modele.length === 1 ? "modelu" : "modeli"}</>}
            </>
          ) : (
            <>Zapotrzebowanie domu: <DoWeryfikacji /></>
          )}
        </span>
      </figcaption>

      {/* Oś (komputer: kolumna nazw 13rem + tor; telefon: tor na całą szerokość, nazwa nad belką). */}
      <div className="mt-5 grid grid-cols-1 gap-x-4 md:grid-cols-[15rem_minmax(0,1fr)]">
        <div className="hidden md:block" />
        <div className="relative h-7 text-xs text-pomocniczy" aria-hidden="true">
          {zz && srodek != null && (
            <span className="liczba absolute bottom-1 -translate-x-1/2 rounded bg-granat px-1.5 py-0.5 font-semibold whitespace-nowrap text-white" style={{ left: proc(srodek) }}>
              {podpisDomu} {opisDomu}
            </span>
          )}
        </div>
      </div>

      <ul className="relative">
        {wiersze.map(({ m, z, d }) => {
          const kolor = m.technologia ? koloryTechnologii[m.technologia] : kolory.atrament;
          const wygaszona = d === "za-mala" || d === "przewymiarowana";
          const nazwa = m.href ? <a href={m.href} className="hover:underline underline-offset-[3px]">{m.nazwa}</a> : m.nazwa;
          const zakresTekst = z ? (z[0] === z[1] ? `${liczbaPl(z[0])} kW` : `${liczbaPl(z[0])}–${liczbaPl(z[1])} kW`) : null;
          return (
            <li key={m.id} className="grid grid-cols-1 gap-x-4 border-t border-ramka py-2.5 md:grid-cols-[15rem_minmax(0,1fr)] md:items-center" data-dopasowanie={d}>
              <div className="mb-1.5 flex items-baseline justify-between gap-2 md:mb-0 md:block">
                <p className="leading-snug font-semibold">
                  <span className="mr-1.5 inline-block h-2 w-2 -translate-y-px rounded-[2px] align-middle" style={{ background: kolor }} aria-hidden="true" />
                  {nazwa}
                  {m.demo && <span className="ml-1.5 align-middle text-xs font-medium text-pomocniczy">demo</span>}
                </p>
                <p className="liczba text-sm whitespace-nowrap text-pomocniczy md:mt-0.5">
                  {zakresTekst ?? "zakres do weryfikacji"}
                  {m.podpis && <span className="hidden md:inline"> · {m.podpis}</span>}
                </p>
              </div>
              <div className="relative h-8">
                {/* siatka */}
                {os.podzialki.map((p) => (
                  <span key={p} aria-hidden="true" className="absolute inset-y-0 w-px bg-ramka" style={{ left: proc(p) }} />
                ))}
                {pasmo}
                {z ? (
                  z[0] === z[1] || m.mocMin == null || m.mocMax == null ? (
                    // Znana tylko jedna wartość: punkt + przerywany „ogon” sygnalizujący brak zakresu modulacji.
                    <span aria-hidden="true" className={`absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white transition-opacity duration-250 ${wygaszona ? "opacity-35" : ""}`} style={{ left: proc(z[1]), background: kolor, boxShadow: `0 0 0 1.5px ${kolor}` }} />
                  ) : (
                    <span aria-hidden="true" className={`absolute top-1/2 h-3 -translate-y-1/2 rounded-full transition-[left,width,opacity] duration-250 ease-out ${wygaszona ? "opacity-35" : ""}`} style={{ left: proc(z[0]), width: szer(z[0], z[1]), minWidth: 6, background: kolor }} />
                  )
                ) : (
                  <span className="absolute inset-x-0 top-1/2 -translate-y-1/2 border-t border-dashed border-ramka-pola" aria-hidden="true" />
                )}
                <span className="sr-only">
                  {m.nazwa}: {zakresTekst ? `zakres pracy ${zakresTekst}` : "zakres pracy do weryfikacji"}
                  {d !== "bez-oceny" && d !== "brak-danych" ? `, ${opisDopasowania[d]}` : ""}
                </span>
              </div>
              {(d === "za-mala" || d === "przewymiarowana" || d === "na-granicy" || d === "brak-danych") && (
                <p className={`col-start-1 text-xs md:col-start-2 ${d === "brak-danych" ? "text-weryfikacja-tekst" : "text-pomocniczy"}`} aria-hidden="true">
                  {opisDopasowania[d]}
                </p>
              )}
            </li>
          );
        })}
      </ul>

      {/* Podziałki osi */}
      <div className="grid grid-cols-1 gap-x-4 border-t border-granat/60 md:grid-cols-[15rem_minmax(0,1fr)]" aria-hidden="true">
        <div className="hidden pt-1 text-right text-xs text-pomocniczy md:block">moc [kW]</div>
        <div className="relative h-6 text-xs text-pomocniczy">
          {os.podzialki.map((p, i) => (
            <span key={p} className={`liczba absolute top-1 ${i === 0 ? "" : i === os.podzialki.length - 1 ? "-translate-x-full" : "-translate-x-1/2"}`} style={{ left: proc(p) }}>
              {liczbaPl(p)}
            </span>
          ))}
        </div>
      </div>

      {legenda && (
        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-pomocniczy">
          <span className="inline-flex items-center gap-1.5"><span className="inline-block h-3 w-5 rounded-[2px] border-x-2 border-dashed" style={{ background: `${kolory.plomien}2E`, borderColor: kolory.plomien }} />zapotrzebowanie domu (szacunek od–do)</span>
          <span className="inline-flex items-center gap-1.5"><span className="inline-block h-2.5 w-6 rounded-full bg-granat" />zakres pracy modelu (karta producenta)</span>
          <span className="inline-flex items-center gap-1.5"><span className="inline-block h-3 w-3 rounded-full border-2 border-white bg-granat shadow-[0_0_0_1.5px_var(--color-granat)]" />znana tylko moc nominalna</span>
        </div>
      )}
    </figure>
  );
}
