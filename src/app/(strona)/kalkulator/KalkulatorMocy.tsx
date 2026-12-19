"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { dobierz, zakresWskaznikowy, type DaneDomu, type Ocieplenie, type Ogrzewanie, type Paliwo } from "@/lib/dobor";
import { etykietyPaliw, etykietyZrodel, paliwa, type WspolczynnikiDoboru } from "@/lib/silnik/wspolczynniki";
import { przedzialyRokuBudowy, type PrzedzialRoku } from "@/lib/konfiguracja";
import { kw, DO_WERYFIKACJI } from "@/lib/format";
import { Demo } from "@/components/ui/Odznaka";
import { Ikona } from "@/components/ui/Ikona";
import { formatujKod, KOD_POCZTOWY } from "@/components/strona/przewodnikLogika";
import { sprawdzKod, type MiejsceDomu } from "@/components/strona/akcjePrzewodnika";
import { zdarzenieLejka } from "@/components/strona/zdarzenie";

export interface StanKalkulatoraMocy {
  kod: string;
  metraz: number;
  rok: PrzedzialRoku | "nie_wiem";
  ocieplenie: Ocieplenie;
  okna: "stare" | "wymienione" | "nowe" | "nie_wiem";
  wentylacja: "grawitacyjna" | "mechaniczna" | "nie_wiem";
  osoby: number | null;
  ogrzewanie: Ogrzewanie;
  paliwo: Paliwo | "nie_wiem";
  zuzycie: string;
}

const OCIEPLENIA: { w: Ocieplenie; e: string }[] = [{ w: "brak", e: "Brak" }, { w: "czesciowe", e: "Częściowe" }, { w: "pelne", e: "Pełne" }, { w: "nie_wiem", e: "Nie wiem" }];
const OKNA: { w: StanKalkulatoraMocy["okna"]; e: string }[] = [{ w: "stare", e: "Stare, nieszczelne" }, { w: "wymienione", e: "Wymienione (dwie szyby)" }, { w: "nowe", e: "Nowe, trzy szyby" }, { w: "nie_wiem", e: "Nie wiem" }];
const WENTYLACJE: { w: StanKalkulatoraMocy["wentylacja"]; e: string }[] = [{ w: "grawitacyjna", e: "Grawitacyjna (kratki)" }, { w: "mechaniczna", e: "Mechaniczna z odzyskiem ciepła" }, { w: "nie_wiem", e: "Nie wiem" }];
const OGRZEWANIA: { w: Ogrzewanie; e: string }[] = [{ w: "grzejniki", e: "Grzejniki" }, { w: "podlogowka", e: "Podłogówka" }, { w: "mieszane", e: "Grzejniki + podłogówka" }, { w: "nie_wiem", e: "Nie wiem" }];
const liczba = new Intl.NumberFormat("pl-PL", { maximumFractionDigits: 3 });

function Kafelki<T extends string>({ id, etykieta, opcje, wartosc, zmien, podpis }: { id: string; etykieta: string; opcje: { w: T; e: string }[]; wartosc: T; zmien: (w: T) => void; podpis?: string }) {
  return (
    <fieldset>
      <legend className="etykieta">{etykieta}</legend>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-describedby={podpis ? `${id}-podpis` : undefined}>
        {opcje.map((o) => (
          <label key={o.w} className="inline-flex min-h-11 cursor-pointer items-center rounded-full border border-popiol bg-white px-4 text-sm font-semibold hover:border-plomien has-[:checked]:border-granat has-[:checked]:bg-granat has-[:checked]:text-white has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-plomien">
            <input type="radio" name={id} value={o.w} checked={wartosc === o.w} onChange={() => zmien(o.w)} className="sr-only" />{o.e}
          </label>
        ))}
      </div>
      {podpis && <p id={`${id}-podpis`} className="mt-1.5 text-xs text-pomocniczy">{podpis}</p>}
    </fieldset>
  );
}

/** Kalkulator zapotrzebowania na moc: silnik doboru (src/lib/dobor.ts) ze współczynnikami zatwierdzonymi w bazie. */
export function KalkulatorMocy({ wsp, poczatkowy, miejscePoczatkowe }: { wsp: WspolczynnikiDoboru; poczatkowy: StanKalkulatoraMocy; miejscePoczatkowe: MiejsceDomu | null }) {
  const [s, setS] = useState(poczatkowy);
  const [miejsce, setMiejsce] = useState<MiejsceDomu | null>(miejscePoczatkowe);
  const [bladKodu, setBladKodu] = useState<string | null>(null);
  const zgloszono = useRef(false);
  const zmien = <K extends keyof StanKalkulatoraMocy>(k: K, v: StanKalkulatoraMocy[K]) => {
    if (!zgloszono.current) { zgloszono.current = true; zdarzenieLejka("KALKULATOR_MOCY"); }
    setS((x) => ({ ...x, [k]: v }));
  };

  useEffect(() => {
    let aktualne = true;
    if (KOD_POCZTOWY.test(s.kod)) { if (s.kod !== miejsce?.kod) void sprawdzKod(s.kod).then((m) => { if (aktualne) { setMiejsce(m); setBladKodu(m ? null : "Nie znamy tego kodu – policzymy bez lokalizacji."); } }); }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    else setMiejsce(null);
    return () => { aktualne = false; };
  }, [s.kod, miejsce?.kod]);

  const zuzycie = Number(s.zuzycie.replace(",", "."));
  const dane: DaneDomu = {
    kodPocztowy: s.kod, metraz: s.metraz, rokBudowy: s.rok, ocieplenie: s.ocieplenie, paliwo: s.paliwo,
    zuzycie: Number.isFinite(zuzycie) && zuzycie > 0 ? zuzycie : null, ogrzewanie: s.ogrzewanie, osoby: s.osoby,
  };
  const wynik = dobierz(dane, wsp); // czyste i szybkie – liczymy przy każdej zmianie
  const cwu = wynik.cwu.mocKw ?? 0;
  const zakres = wynik.zakresWskaznikowyKw ? [Math.floor(wynik.zakresWskaznikowyKw[0] + cwu), Math.ceil(wynik.zakresWskaznikowyKw[1] + cwu)] : null;

  // Parametry do wyniku, zapytania i adresu (link do udostępnienia).
  const q = new URLSearchParams();
  q.set("metraz", String(s.metraz)); q.set("rok", s.rok); q.set("ocieplenie", s.ocieplenie);
  if (s.paliwo !== "nie_wiem") q.set("paliwo", s.paliwo);
  if (dane.zuzycie) q.set("zuzycie", String(dane.zuzycie));
  if (s.osoby) q.set("osoby", String(s.osoby));
  if (s.ogrzewanie !== "nie_wiem") q.set("ogrzewanie", s.ogrzewanie);
  if (KOD_POCZTOWY.test(s.kod)) q.set("kod", s.kod);
  if (s.okna !== "nie_wiem") q.set("okna", s.okna);
  if (s.wentylacja !== "nie_wiem") q.set("wentylacja", s.wentylacja);
  const parametry = q.toString();
  useEffect(() => {
    const u = new URL(window.location.href);
    for (const k of ["metraz", "rok", "ocieplenie", "paliwo", "zuzycie", "osoby", "ogrzewanie", "kod", "okna", "wentylacja"]) u.searchParams.delete(k);
    for (const [k, v] of new URLSearchParams(parametry)) u.searchParams.set(k, v);
    window.history.replaceState(null, "", u.toString());
  }, [parametry]);

  const rokEfektywny = s.rok === "nie_wiem" ? wsp.domyslne.rok : s.rok;
  const wm2 = rokEfektywny ? wsp.wskaznikiWm2[rokEfektywny] : null;
  const zakresCo = rokEfektywny ? zakresWskaznikowy(wsp, s.metraz, rokEfektywny) : null;
  const pozycja = wsp.pozycjaOcieplenia[s.ocieplenie];
  const z = (k: string) => etykietyZrodel[wsp.zrodla[k] ?? "brak"];
  const p = s.paliwo !== "nie_wiem" ? wsp.paliwa[s.paliwo] : null;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_420px]">
      <div className="karta space-y-6 p-5 md:p-6">
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="km-metraz" className="etykieta">Powierzchnia ogrzewana (m²)</label>
            <input id="km-metraz" className="pole" type="number" inputMode="numeric" min={20} max={1000} value={s.metraz} onChange={(e) => zmien("metraz", Math.max(0, Math.min(2000, Math.round(Number(e.target.value) || 0))))} />
            <input type="range" min={30} max={400} step={5} value={Math.min(400, Math.max(30, s.metraz))} onChange={(e) => zmien("metraz", Number(e.target.value))} aria-label="Powierzchnia – suwak" className="mt-2 h-8 w-full accent-[#f97316]" />
          </div>
          <div>
            <label htmlFor="km-kod" className="etykieta">Kod pocztowy <span className="font-normal text-pomocniczy">(opcjonalnie)</span></label>
            <input id="km-kod" className="pole" inputMode="numeric" autoComplete="postal-code" placeholder="00-000" maxLength={6} value={s.kod} onChange={(e) => zmien("kod", formatujKod(e.target.value))} aria-describedby="km-kod-info" />
            <p id="km-kod-info" className="mt-1.5 text-xs text-pomocniczy" aria-live="polite">
              {miejsce ? <>{miejsce.gmina}, pow. {miejsce.powiat} · strefa klimatyczna: {miejsce.strefa ?? DO_WERYFIKACJI}{miejsce.demo && <> <Demo /></>}</> : bladKodu ?? "Po kodzie pokażemy gminę i strefę klimatyczną (jeśli jest w bazie)."}
            </p>
          </div>
        </div>
        <Kafelki id="km-rok" etykieta="Rok budowy" opcje={[...przedzialyRokuBudowy.map((x) => ({ w: x.klucz as PrzedzialRoku | "nie_wiem", e: x.etykieta })), { w: "nie_wiem" as const, e: "Nie wiem" }]} wartosc={s.rok} zmien={(w) => zmien("rok", w)} />
        <Kafelki id="km-ociep" etykieta="Ocieplenie ścian i dachu" opcje={OCIEPLENIA} wartosc={s.ocieplenie} zmien={(w) => zmien("ocieplenie", w)} />
        <div className="grid gap-5 sm:grid-cols-2">
          <Kafelki id="km-okna" etykieta="Okna" opcje={OKNA} wartosc={s.okna} zmien={(w) => zmien("okna", w)} podpis="Przekażemy instalatorowi. Na wynik nie wpływa – brak zatwierdzonego współczynnika." />
          <Kafelki id="km-went" etykieta="Wentylacja" opcje={WENTYLACJE} wartosc={s.wentylacja} zmien={(w) => zmien("wentylacja", w)} podpis="Przekażemy instalatorowi. Na wynik nie wpływa – brak zatwierdzonego współczynnika." />
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <p className="etykieta" id="km-osoby-et">Domownicy (ciepła woda)</p>
            <div className="flex items-center gap-2" role="group" aria-labelledby="km-osoby-et">
              <button type="button" className="przycisk-drugi h-12 w-12 px-0 text-xl" aria-label="Mniej osób" onClick={() => zmien("osoby", Math.max(1, (s.osoby ?? 2) - 1))}>−</button>
              <output className="w-20 text-center font-naglowek text-2xl font-extrabold" aria-live="polite">{s.osoby ?? "–"}</output>
              <button type="button" className="przycisk-drugi h-12 w-12 px-0 text-xl" aria-label="Więcej osób" onClick={() => zmien("osoby", Math.min(12, (s.osoby ?? 2) + 1))}>+</button>
            </div>
          </div>
          <Kafelki id="km-ogrz" etykieta="Ogrzewanie w pokojach" opcje={OGRZEWANIA} wartosc={s.ogrzewanie} zmien={(w) => zmien("ogrzewanie", w)} />
        </div>
        <details className="rounded-2xl border border-ramka p-4">
          <summary className="cursor-pointer font-semibold">Znam roczne zużycie opału (dokładniej)</summary>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="km-paliwo" className="etykieta">Czym grzejesz dziś</label>
              <select id="km-paliwo" className="pole" value={s.paliwo} onChange={(e) => zmien("paliwo", e.target.value as StanKalkulatoraMocy["paliwo"])}>
                <option value="nie_wiem">Wybierz</option>
                {paliwa.map((x) => <option key={x} value={x}>{etykietyPaliw[x].etykieta}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="km-zuzycie" className="etykieta">Zużycie w sezonie{s.paliwo !== "nie_wiem" ? ` (${etykietyPaliw[s.paliwo].jednostka})` : ""}</label>
              <input id="km-zuzycie" className="pole" inputMode="decimal" value={s.zuzycie} disabled={s.paliwo === "nie_wiem"} onChange={(e) => zmien("zuzycie", e.target.value.replace(/[^\d,.]/g, "").slice(0, 10))} />
            </div>
          </div>
        </details>
        {/* Telefon: wynik na żywo przyklejony do dołu podczas wypełniania */}
        <div className="sticky bottom-0 -mx-5 -mb-5 flex items-center justify-between gap-3 rounded-b-[inherit] border-t border-ramka bg-white/95 px-5 py-3 backdrop-blur lg:hidden" aria-hidden="true">
          <span><span className="block text-xs text-pomocniczy">Zapotrzebowanie na moc</span><span className="font-naglowek text-xl font-extrabold">{zakres ? `${zakres[0]}–${zakres[1]} kW` : DO_WERYFIKACJI}</span></span>
          <a href="#km-wynik" tabIndex={-1} className="przycisk min-h-11 px-4 text-sm">Wynik i jak liczymy</a>
        </div>
      </div>

      <aside id="km-wynik" className="scroll-mt-24 space-y-4 lg:sticky lg:top-24 lg:self-start" aria-live="polite">
        <section className="rounded-[24px] bg-granat p-6 text-biel">
          <p className="text-sm font-bold tracking-[0.12em] text-plomien uppercase">Zapotrzebowanie na moc</p>
          <p className="mt-2 font-naglowek text-[clamp(3rem,2rem+4vw,4.5rem)] leading-none font-extrabold tracking-[-0.04em]">{zakres ? <>{zakres[0]}–{zakres[1]}<span className="ml-1.5 text-[0.45em] text-plomien">kW</span></> : <span className="text-3xl">{DO_WERYFIKACJI}</span>}</p>
          <p className="mt-2 text-sm text-biel/75">{wynik.mocKw != null ? `Szacunek środkowy ${kw(wynik.mocKw)} (C.O. ${kw(wynik.mocCoKw)}${wynik.cwu.mocKw != null ? ` + C.W.U. ${kw(wynik.cwu.mocKw)}` : ""}).` : "Szacunek środkowy do weryfikacji."} Wiążącą moc ustala instalator.{wynik.demo && <> <Demo /></>}</p>
          <dl className="mt-4 grid grid-cols-2 gap-2 border-t border-white/10 pt-4 text-sm">
            <dt className="text-biel/60">Zasobnik C.W.U.</dt><dd className="text-right font-semibold">{wynik.cwu.zasobnikL == null ? DO_WERYFIKACJI : `${wynik.cwu.zasobnikL} l`}</dd>
            <dt className="text-biel/60">Temperatura zasilania</dt><dd className="text-right font-semibold">{wynik.temperaturaZasilania === "do_weryfikacji" ? DO_WERYFIKACJI : wynik.temperaturaZasilania}</dd>
            <dt className="text-biel/60">Strefa klimatyczna</dt><dd className="text-right font-semibold">{miejsce?.strefa ?? DO_WERYFIKACJI}</dd>
          </dl>
          {wynik.powodyWeryfikacji.length > 0 && <p className="mt-3 rounded-xl bg-white/10 p-3 text-sm">{wynik.powodyWeryfikacji.join(" ")}</p>}
          <div className="mt-5 grid gap-2">
            <Link href={`/zapytanie?${parametry}&zrodlo=kalkulator-mocy`} onClick={() => zdarzenieLejka("FORMULARZ_OTWARTY")} className="przycisk w-full">Umów bezpłatne oględziny <Ikona nazwa="strzalka" /></Link>
            <Link href={`/dobor/wynik?${parametry}`} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-przycisk border border-white/30 px-5 font-semibold text-biel hover:border-white/60">Zobacz zestaw i koszt z montażem</Link>
          </div>
        </section>

        <details className="karta p-5" open>
          <summary className="cursor-pointer font-naglowek text-lg font-extrabold">Jak liczymy</summary>
          <ol className="mt-3 list-decimal space-y-2.5 pl-5 text-sm text-pomocniczy">
            <li>
              <b className="text-granat">Wskaźnik na m².</b> Dla domu z okresu {rokEfektywny ? przedzialyRokuBudowy.find((x) => x.klucz === rokEfektywny)?.etykieta : "–"}{s.rok === "nie_wiem" && rokEfektywny ? " (przyjęty, bo „nie wiem”)" : ""}:{" "}
              {wm2 ? <>{wm2[0]}–{wm2[1]} W/m² × {s.metraz} m² = {zakresCo ? `${kw(Math.round(zakresCo[0] * 10) / 10)} – ${kw(Math.round(zakresCo[1] * 10) / 10)}` : DO_WERYFIKACJI}.</> : DO_WERYFIKACJI + "."}
              {" "}Źródło: {z("dobor.wskazniki_w_m2")}.
            </li>
            <li>
              <b className="text-granat">Ocieplenie</b> wybiera miejsce w tym przedziale: {pozycja == null ? DO_WERYFIKACJI : `${liczba.format(pozycja)} (0 = dolna granica, 1 = górna)`} → C.O. {kw(wynik.mocWskaznikowaKw)}. Źródło: {z("dobor.pozycja_ocieplenia")}.
            </li>
            <li>
              <b className="text-granat">Zużycie opału</b> (jeśli podasz): zużycie × wartość opałowa{p ? ` (${p.kWhNaJednostke == null ? DO_WERYFIKACJI : liczba.format(p.kWhNaJednostke)} kWh/${etykietyPaliw[s.paliwo as Paliwo].jednostka})` : ""} × sprawność starego źródła{p ? ` (${p.sprawnoscStara == null ? DO_WERYFIKACJI : liczba.format(p.sprawnoscStara)})` : ""} ÷ {wsp.rownowazneGodziny == null ? "godziny pracy (do weryfikacji)" : `${wsp.rownowazneGodziny} h pracy w roku`} = {dane.zuzycie ? kw(wynik.mocZuzyciaKw) : "nie podano – pomijamy"}. Gdy obie metody są policzone, bierzemy średnią. Źródło: {z("dobor.paliwa")}.
            </li>
            <li>
              <b className="text-granat">Ciepła woda:</b> {s.osoby ?? "–"} os. × {wsp.cwu.litryNaOsobe == null ? DO_WERYFIKACJI : `${wsp.cwu.litryNaOsobe} l`} na dobę → zasobnik {wynik.cwu.zasobnikL == null ? DO_WERYFIKACJI : `${wynik.cwu.zasobnikL} l`}, moc {wynik.cwu.mocKw == null ? DO_WERYFIKACJI : `+${kw(wynik.cwu.mocKw)}`}. Źródło: {z("dobor.cwu")}.
            </li>
            <li><b className="text-granat">Okna, wentylacja i strefa klimatyczna</b> nie zmieniają dziś wyniku: w bazie nie ma zatwierdzonych współczynników (do weryfikacji). Zapisujemy je i przekazujemy instalatorowi.</li>
          </ol>
          {wynik.zalozenia.length > 0 && <p className="mt-3 text-xs text-pomocniczy">Założenia: {wynik.zalozenia.join(" ")}</p>}
          <p className="mt-3 text-xs text-pomocniczy">To metoda szacunkowa, nie projekt instalacji ani obliczenie obciążenia cieplnego budynku. Dlatego pokazujemy zakres.</p>
        </details>
      </aside>
    </div>
  );
}
