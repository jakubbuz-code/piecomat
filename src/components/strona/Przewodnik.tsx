"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { WspolczynnikiDoboru } from "@/lib/silnik/wspolczynniki";
import { przedzialyRokuBudowy } from "@/lib/konfiguracja";
import { kw, kwota } from "@/lib/format";
import { Ikona } from "@/components/ui/Ikona";
import { Demo } from "@/components/ui/Odznaka";
import { FormularzKartyDomu, type TrescZgody } from "@/components/formularze/FormularzKartyDomu";
import {
  formatujKod, KOD_POCZTOWY, odmianaModeli, parametryZOdpowiedzi, pasuje, propozycje, tekstZakresu, wynikPrzewodnika, zakresMocy,
  type Odpowiedzi, type ProduktPrzewodnika,
} from "./przewodnikLogika";
import { sprawdzKod, type MiejsceDomu } from "./akcjePrzewodnika";
import { zdarzenieLejka } from "./zdarzenie";
import { PasmoMocy } from "@/components/wizualne/PasmoMocy";
import { technologiaZKategorii } from "@/components/wizualne/tokeny";

export type { ProduktPrzewodnika } from "./przewodnikLogika";

type Pole = "teraz" | "metraz" | "rok" | "ocieplenie" | "priorytet" | "kod";
interface Opcja { w: string; e: string; o?: string; ikona?: string }
interface Krok { pole: Pole; pytanie: string; krotko: string; opcje?: Opcja[] }

const KLUCZ = "pcm_przewodnik_v2";

const KROKI: Krok[] = [
  { pole: "teraz", krotko: "Ogrzewanie dziś", pytanie: "Czym ogrzewasz dom dziś?", opcje: [
    { w: "wegiel", e: "Węgiel lub ekogroszek", o: "stary kocioł", ikona: "plomien" },
    { w: "gaz", e: "Gaz", o: "kocioł gazowy", ikona: "gaz" },
    { w: "prad", e: "Prąd", o: "grzejniki, piec akumulacyjny", ikona: "prad" },
    { w: "pellet", e: "Pellet", o: "kocioł na pellet", ikona: "plomien" },
    { w: "drewno", e: "Drewno", o: "kocioł lub kominek", ikona: "drewno" },
    { w: "brak", e: "Nowy dom", o: "jeszcze bez ogrzewania", ikona: "dom" },
  ] },
  { pole: "metraz", krotko: "Powierzchnia", pytanie: "Ile metrów ogrzewasz?" },
  { pole: "rok", krotko: "Rok budowy", pytanie: "Kiedy zbudowano dom?", opcje: [...przedzialyRokuBudowy.map((p) => ({ w: p.klucz, e: p.etykieta })), { w: "nie_wiem", e: "Nie wiem" }] },
  { pole: "ocieplenie", krotko: "Ocieplenie", pytanie: "Jak dom jest ocieplony?", opcje: [
    { w: "brak", e: "Brak ocieplenia", o: "ściany bez styropianu lub wełny, stare okna" },
    { w: "czesciowe", e: "Częściowo", o: "np. tylko dach albo tylko nowe okna" },
    { w: "pelne", e: "W pełni", o: "ściany, dach i nowe okna" },
    { w: "nie_wiem", e: "Nie wiem" },
  ] },
  { pole: "priorytet", krotko: "Priorytet", pytanie: "Co jest dla Ciebie najważniejsze?", opcje: [
    { w: "rachunki", e: "Niskie rachunki", o: "mogę więcej zapłacić na start" },
    { w: "zakup", e: "Niski koszt zakupu", o: "budżet jest ciasny" },
    { w: "wygoda", e: "Wygoda", o: "bez noszenia opału" },
    { w: "dotacja", e: "Dotacja", o: "chcę skorzystać z Czystego Powietrza" },
  ] },
  { pole: "kod", krotko: "Lokalizacja", pytanie: "Gdzie stoi dom?" },
];

const SZYBKIE_METRAZE = [80, 120, 160, 200, 250];
const OGRZEWANIA = [{ w: "grzejniki", e: "Grzejniki" }, { w: "podlogowka", e: "Podłogówka" }, { w: "mieszane", e: "Grzejniki + podłogówka" }, { w: "nie_wiem", e: "Nie wiem" }] as const;

const etykieta = (pole: Pole, w: string | number | undefined): string => {
  if (w == null) return "";
  if (pole === "metraz") return `${w} m²`;
  if (pole === "kod") return w === "" ? "pominięto" : String(w);
  return KROKI.find((k) => k.pole === pole)?.opcje?.find((o) => o.w === w)?.e ?? "";
};

const naglowekPytania = "mt-1 text-[clamp(1.6rem,1.1rem+1.6vw,2.25rem)] leading-tight outline-none";

export function Przewodnik({ wsp, produkty, zgodaMarketing, poczatkowe = null }: { wsp: WspolczynnikiDoboru; produkty: ProduktPrzewodnika[]; zgodaMarketing: TrescZgody; poczatkowe?: Odpowiedzi | null }) {
  const [odp, setOdp] = useState<Odpowiedzi>(() => poczatkowe ?? { metraz: wsp.domyslne.metraz ?? 140 });
  const [krok, setKrok] = useState(poczatkowe ? KROKI.length : 0);
  const [suwaki, setSuwaki] = useState(false);
  const [pokaz, setPokaz] = useState(false);
  const [karta, setKarta] = useState(false);
  const [kodWpis, setKodWpis] = useState(poczatkowe?.kod ?? "");
  const [bladKodu, setBladKodu] = useState<string | null>(null);
  const [miejsce, setMiejsce] = useState<MiejsceDomu | null>(null);
  const pytanieRef = useRef<HTMLHeadingElement>(null);
  const poprzedniKrok = useRef({ krok, suwaki: false });
  const wystartowal = useRef(false);

  useEffect(() => {
    if (poczatkowe) return; // link powrotny z karty domu ma pierwszeństwo przed zapisanym postępem
    try {
      const z = JSON.parse(localStorage.getItem(KLUCZ) ?? "null") as { odp: Odpowiedzi; krok: number } | null;
      if (z?.odp && typeof z.odp.metraz === "number") {
        // Przywrócenie postępu z localStorage (dostępne dopiero po hydratacji).
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setOdp(z.odp);
        setKodWpis(z.odp.kod ?? "");
        const przywrocony = Math.min(Math.max(0, z.krok), KROKI.length);
        poprzedniKrok.current = { krok: przywrocony, suwaki: false }; // bez przenoszenia focusu przy wejściu na stronę
        setKrok(przywrocony);
      }
    } catch {}
  }, [poczatkowe]);
  useEffect(() => { try { localStorage.setItem(KLUCZ, JSON.stringify({ odp, krok })); } catch {} }, [odp, krok]);
  // Focus na nowym pytaniu tylko po zmianie kroku przez klienta (nie przy pierwszym renderze – także w StrictMode).
  useEffect(() => {
    const p = poprzedniKrok.current;
    if (p.krok === krok && p.suwaki === suwaki) return;
    poprzedniKrok.current = { krok, suwaki };
    pytanieRef.current?.focus();
  }, [krok, suwaki]);

  // Kod pocztowy → gmina, powiat, instalator (bez danych osobowych).
  useEffect(() => {
    let aktualne = true;
    if (odp.kod && KOD_POCZTOWY.test(odp.kod)) void sprawdzKod(odp.kod).then((m) => { if (aktualne) setMiejsce(m); });
    // eslint-disable-next-line react-hooks/set-state-in-effect
    else setMiejsce(null);
    return () => { aktualne = false; };
  }, [odp.kod]);

  const wynik = useMemo(() => wynikPrzewodnika(wsp, odp), [odp, wsp]);
  const zakres = useMemo(() => zakresMocy(wsp, odp, wynik), [odp, wsp, wynik]);
  const moc = wynik?.mocKw ?? null;
  const lista = useMemo(() => (moc == null ? [] : propozycje(produkty, moc, odp.priorytet)), [produkty, moc, odp.priorytet]);
  const pasujace = useMemo(() => (moc == null ? [] : produkty.filter((p) => pasuje(p, moc))), [produkty, moc]);
  const ilePasuje = pasujace.length;
  const koniec = krok >= KROKI.length;
  const parametry = parametryZOdpowiedzi(odp).toString();
  const demo = Boolean(wynik?.demo || miejsce?.demo);
  const zgloszonyWynik = useRef(false);
  // Lejek: wynik przewodnika (3 propozycje) – raz na wizytę, tylko gdy klient przeszedł pytania w tej karcie.
  useEffect(() => {
    if (koniec && wystartowal.current && !zgloszonyWynik.current) { zgloszonyWynik.current = true; zdarzenieLejka("PRZEWODNIK_WYNIK"); }
  }, [koniec]);

  const start = () => {
    if (wystartowal.current) return;
    wystartowal.current = true;
    zdarzenieLejka("START_PRZEWODNIKA");
    zdarzenieLejka("START_DOBORU");
  };
  const dalej = () => { zdarzenieLejka("PYTANIE", { krok: krok + 1 }); setKrok((k) => k + 1); };
  const wybierz = (pole: Pole, w: string) => {
    start();
    setOdp((o) => ({ ...o, [pole]: w }));
    dalej();
  };
  const zapiszKod = (wpis: string) => {
    if (!KOD_POCZTOWY.test(wpis)) { setBladKodu("Wpisz kod w formacie 00-000, np. 32-020 – albo pomiń to pytanie."); return; }
    setBladKodu(null);
    setOdp((o) => ({ ...o, kod: wpis }));
    zdarzenieLejka("KOD_PODANY");
    dalej();
  };
  const pominKod = () => { setBladKodu(null); setOdp((o) => ({ ...o, kod: "" })); zdarzenieLejka("KOD_POMINIETY"); dalej(); };

  const k = KROKI[krok];
  // Klawiatura: cyfry 1–9 wybierają odpowiedź, Backspace wraca (poza polami tekstowymi).
  const klawisz = (e: React.KeyboardEvent) => {
    if (koniec || suwaki || e.altKey || e.ctrlKey || e.metaKey) return;
    const t = e.target as HTMLElement;
    if (t.tagName === "INPUT" || t.tagName === "TEXTAREA") return;
    if (e.key === "Backspace" && krok > 0) { e.preventDefault(); setKrok((x) => x - 1); return; }
    const n = Number(e.key);
    if (k?.opcje && Number.isInteger(n) && n >= 1 && n <= k.opcje.length) { e.preventDefault(); wybierz(k.pole, k.opcje[n - 1].w); }
  };

  const mocDuza = zakres ? <>{zakres.od}–{zakres.do}<span className="ml-1.5 text-[0.5em] opacity-70">kW</span></> : <>—<span className="ml-1.5 text-[0.5em] opacity-70">kW</span></>;
  const podpisMocy = !zakres
    ? (odp.rok ? "Zakres mocy: do weryfikacji (brak zatwierdzonych wskaźników)" : "Zakres policzymy po pytaniu o rok budowy")
    : moc != null ? `szacunek środkowy ok. ${kw(moc)} · wiążącą moc ustala instalator` : "zakres zawęzimy po pytaniu o ocieplenie";

  const pasekPostepu = (
    <div className="flex gap-1.5" aria-hidden="true">
      {KROKI.map((_, i) => <span key={i} className={`h-1.5 flex-1 rounded-full ${i < krok || koniec ? "bg-plomien" : i === krok ? "bg-plomien/60" : "bg-popiol"}`} />)}
    </div>
  );

  const przyciskWstecz = (cel: () => void, tekst = "Wstecz") => (
    <button type="button" onClick={cel} className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-pomocniczy hover:text-granat"><Ikona nazwa="wstecz" className="h-4 w-4" /> {tekst}</button>
  );

  const kafelki = (pole: Pole, opcje: readonly { w: string; e: string }[], wartosc: string | undefined, zmien: (w: string) => void) => (
    <div className="flex flex-wrap gap-2" role="group">
      {opcje.map((o) => (
        <button key={o.w} type="button" aria-pressed={wartosc === o.w} onClick={() => zmien(o.w)}
          className={`min-h-11 rounded-full border px-4 text-sm font-semibold ${wartosc === o.w ? "border-granat bg-granat text-white" : "border-popiol bg-white hover:border-plomien"}`}>{o.e}</button>
      ))}
    </div>
  );

  return (
    <>
    {/* Telefon: skrócona karta domu przyklejona nad pytaniami */}
    <div className="sticky top-16 z-30 -mx-4 mb-3 border-b border-white/10 bg-granat/95 px-4 py-2.5 backdrop-blur md:hidden" aria-hidden={false}>
      <div className="flex items-center gap-3 text-biel">
        <Ikona nazwa="dom" className="h-5 w-5 shrink-0 text-plomien" />
        <p className="mr-auto text-sm leading-tight">
          <span className="block text-xs text-biel/60">Twój dom{miejsce ? ` · ${miejsce.gmina}` : ""}</span>
          <span className="font-naglowek text-lg font-extrabold">{zakres ? tekstZakresu(zakres) : "— kW"}</span>
          {demo && <> <Demo /></>}
        </p>
        {moc != null ? (
          <a href="#pasujace" onClick={() => setPokaz(true)} className="rounded-full bg-white/10 px-3 py-1.5 text-sm font-semibold">{ilePasuje} {odmianaModeli(ilePasuje)}</a>
        ) : (
          <span className="text-xs text-biel/60">{koniec ? "Gotowe" : `Pytanie ${krok + 1}/${KROKI.length}`}</span>
        )}
      </div>
    </div>

    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] lg:items-start lg:gap-6">
      {/* Karta domu (komputer i tablet) */}
      <aside className="hidden rounded-[22px] border border-white/10 bg-white/5 p-6 text-biel md:block lg:sticky lg:top-24 lg:order-last" aria-live="polite" aria-label="Karta Twojego domu">
        <p className="font-naglowek text-xl font-extrabold text-biel">Karta Twojego domu</p>
        <p className="text-sm text-biel/60">Uzupełnia się z każdą odpowiedzią</p>
        <p className="mt-4 font-naglowek text-[clamp(2.5rem,1.6rem+3vw,4rem)] leading-none font-extrabold tracking-[-0.04em] whitespace-nowrap text-biel">{mocDuza}</p>
        <p className="mt-1 text-sm text-biel/70">{podpisMocy}{demo && <> <Demo /></>}</p>
        <dl className="mt-5 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 border-t border-white/10 pt-4 text-sm">
          {KROKI.map((kr, i) => {
            const v = kr.pole === "metraz" ? (krok > 1 || koniec ? etykieta("metraz", odp.metraz) : "") : kr.pole === "kod" ? (odp.kod === undefined ? "" : miejsce ? `${miejsce.gmina}, pow. ${miejsce.powiat}` : etykieta("kod", odp.kod)) : etykieta(kr.pole, odp[kr.pole] as string | undefined);
            return (
              <div key={kr.pole} className="contents">
                <dt className="text-biel/60">{KROKI[i].krotko}</dt>
                <dd className={`text-right font-semibold ${v ? "text-biel" : "text-biel/30"}`}>{v || "…"}</dd>
              </div>
            );
          })}
          <dt className="text-biel/60">Ciepła woda</dt><dd className="text-right font-semibold text-biel">{odp.osoby ? `${odp.osoby} os.` : "w suwakach"}</dd>
        </dl>
        {moc != null && (
          <div className="mt-4 flex items-center gap-3 rounded-2xl bg-granat/60 px-4 py-3">
            <span className="text-sm text-biel/70">Pasujące modele</span>
            <span className="mr-auto font-naglowek text-2xl font-extrabold text-biel">{ilePasuje}</span>
            <a href="#pasujace" onClick={() => setPokaz(true)} className="przycisk min-h-10 px-4 text-sm">Zobacz</a>
          </div>
        )}
      </aside>

      {/* Rozmowa */}
      <div id="przewodnik" className="scroll-mt-32 rounded-[24px] bg-white p-5 text-granat shadow-[0_30px_60px_-30px_rgba(0,0,0,0.6)] md:p-7" onKeyDown={klawisz}>
        {suwaki ? (
          <>
            <p className="text-sm font-bold text-pomocniczy">Dopracuj suwakami</p>
            <h2 ref={pytanieRef} tabIndex={-1} className={naglowekPytania}>Zmieniaj dane – moc liczy się na żywo</h2>
            <div className="mt-5 space-y-5">
              <div>
                <label htmlFor="pcm-s-metraz" className="etykieta">Powierzchnia ogrzewana: <b>{odp.metraz} m²</b></label>
                <input id="pcm-s-metraz" type="range" min={30} max={400} step={5} value={odp.metraz} onChange={(e) => setOdp((o) => ({ ...o, metraz: Number(e.target.value) }))} className="h-10 w-full accent-[#f97316]" />
              </div>
              <div><p className="etykieta" id="pcm-s-rok">Rok budowy</p>{kafelki("rok", KROKI[2].opcje!, odp.rok, (w) => setOdp((o) => ({ ...o, rok: w as Odpowiedzi["rok"] })))}</div>
              <div><p className="etykieta">Ocieplenie</p>{kafelki("ocieplenie", KROKI[3].opcje!, odp.ocieplenie, (w) => setOdp((o) => ({ ...o, ocieplenie: w as Odpowiedzi["ocieplenie"] })))}</div>
              <div>
                <label htmlFor="pcm-s-osoby" className="etykieta">Domownicy (ciepła woda): <b>{odp.osoby ?? "nie podano"}</b></label>
                <input id="pcm-s-osoby" type="range" min={1} max={8} step={1} value={odp.osoby ?? 4} onChange={(e) => setOdp((o) => ({ ...o, osoby: Number(e.target.value) }))} className="h-10 w-full accent-[#f97316]" />
              </div>
              <div><p className="etykieta">Ogrzewanie w pokojach</p>{kafelki("ocieplenie", OGRZEWANIA, odp.ogrzewanie, (w) => setOdp((o) => ({ ...o, ogrzewanie: w as Odpowiedzi["ogrzewanie"] })))}</div>
            </div>
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-biel px-4 py-3">
              <p><span className="block text-xs text-pomocniczy">Zapotrzebowanie na moc</span><span className="font-naglowek text-2xl font-extrabold">{zakres ? tekstZakresu(zakres) : "do weryfikacji"}</span>{moc != null && <span className="ml-2 text-sm text-pomocniczy">środek ok. {kw(moc)}</span>}</p>
              <button type="button" onClick={() => setSuwaki(false)} className="przycisk px-6">Gotowe</button>
            </div>
          </>
        ) : !koniec ? (
          <>
            {pasekPostepu}
            <p className="mt-4 text-sm font-bold text-pomocniczy" aria-live="polite">Pytanie {krok + 1} z {KROKI.length}</p>
            <h2 ref={pytanieRef} tabIndex={-1} className={naglowekPytania}>{k.pytanie}</h2>
            {k.pole === "metraz" ? (
              <div className="mt-5">
                <p className="font-naglowek text-5xl font-extrabold tracking-[-0.03em]" aria-hidden="true">{odp.metraz} m²</p>
                <label htmlFor="pcm-metraz" className="sr-only">Powierzchnia ogrzewana w m²</label>
                <input id="pcm-metraz" type="range" min={30} max={400} step={5} value={odp.metraz} aria-valuetext={`${odp.metraz} metrów kwadratowych`} onChange={(e) => { start(); setOdp((o) => ({ ...o, metraz: Number(e.target.value) })); }} className="mt-3 h-10 w-full accent-[#f97316]" />
                <div className="mt-2 flex flex-wrap gap-2">
                  {SZYBKIE_METRAZE.map((m) => (
                    <button key={m} type="button" aria-pressed={odp.metraz === m} onClick={() => setOdp((o) => ({ ...o, metraz: m }))} className={`min-h-11 rounded-full border px-4 font-semibold ${odp.metraz === m ? "border-granat bg-granat text-white" : "border-popiol bg-white hover:border-plomien"}`}>{m} m²</button>
                  ))}
                </div>
              </div>
            ) : k.pole === "kod" ? (
              <form className="mt-5" noValidate onSubmit={(e) => { e.preventDefault(); zapiszKod(kodWpis); }}>
                <label htmlFor="pcm-kod" className="etykieta">Kod pocztowy</label>
                <input id="pcm-kod" className="pole max-w-48 font-naglowek text-2xl tracking-wider" inputMode="numeric" autoComplete="postal-code" placeholder="00-000" value={kodWpis} maxLength={6}
                  aria-invalid={bladKodu ? true : undefined} aria-describedby={`pcm-kod-info${bladKodu ? " pcm-kod-blad" : ""}`}
                  onChange={(e) => { const v = formatujKod(e.target.value); setKodWpis(v); if (bladKodu && KOD_POCZTOWY.test(v)) setBladKodu(null); if (KOD_POCZTOWY.test(v) && v !== odp.kod) zapiszKod(v); }} />
                {bladKodu && <p id="pcm-kod-blad" className="mt-1 text-sm font-semibold text-red-700" role="alert">{bladKodu}</p>}
                <p id="pcm-kod-info" className="mt-2 max-w-lg text-sm text-pomocniczy">Sprawdzimy przepisy antysmogowe w Twojej gminie, cenę montażu w powiecie i instalatora, który tam działa. Nie prosimy o imię ani telefon.</p>
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                  {przyciskWstecz(() => setKrok((x) => x - 1))}
                  <div className="flex flex-wrap items-center gap-3">
                    <button type="button" onClick={pominKod} className="min-h-11 px-2 font-semibold text-pomocniczy underline underline-offset-4 hover:text-granat">Pomiń to pytanie</button>
                    <button type="submit" className="przycisk px-6">Pokaż wynik <Ikona nazwa="strzalka" /></button>
                  </div>
                </div>
              </form>
            ) : (
              <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {k.opcje!.map((o, i) => {
                  const zaznaczona = odp[k.pole] === o.w;
                  return (
                    <button key={o.w} type="button" onClick={() => wybierz(k.pole, o.w)} aria-pressed={zaznaczona} aria-keyshortcuts={i < 9 ? String(i + 1) : undefined}
                      className={`relative flex min-h-24 flex-col items-start gap-1 rounded-2xl border-2 p-3.5 text-left transition hover:-translate-y-0.5 hover:border-plomien ${zaznaczona ? "border-granat bg-biel" : "border-popiol bg-white"}`}>
                      <span className="absolute top-2 right-2.5 hidden text-xs font-semibold text-pomocniczy/70 md:block" aria-hidden="true">{i + 1}</span>
                      {o.ikona && <Ikona nazwa={o.ikona} className="mb-1 h-6 w-6 text-granat" />}
                      <span className="font-semibold leading-tight">{o.e}</span>
                      {o.o && <span className="text-sm leading-snug text-pomocniczy">{o.o}</span>}
                    </button>
                  );
                })}
              </div>
            )}
            {k.pole !== "kod" && (
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                {krok > 0 ? przyciskWstecz(() => setKrok((x) => x - 1)) : <span />}
                {k.pole === "metraz" ? <button type="button" onClick={() => { start(); dalej(); }} className="przycisk px-6">Dalej <Ikona nazwa="strzalka" /></button> : <span className="text-sm text-pomocniczy"><span className="md:hidden">Dotknij odpowiedzi, żeby przejść dalej</span><span className="hidden md:inline">Kliknij odpowiedź albo naciśnij jej numer</span></span>}
              </div>
            )}
          </>
        ) : (
          <>
            {pasekPostepu}
            <p className="mt-4 text-sm font-bold text-pomocniczy">Gotowe</p>
            <h2 ref={pytanieRef} tabIndex={-1} className={naglowekPytania}>
              {zakres ? <>Twój dom potrzebuje ok. {tekstZakresu(zakres)}</> : <>Moc do weryfikacji</>}
            </h2>
            <p className="mt-2 text-sm text-pomocniczy">
              {moc != null && <>Szacunek środkowy {kw(moc)}. Wiążącą moc ustala instalator po oględzinach. </>}
              {wynik && moc == null && wynik.powodyWeryfikacji.join(" ")}
            </p>
            <p className="mt-2 flex flex-wrap items-center gap-x-2 text-sm">
              <Ikona nazwa="dom" className="h-4 w-4 text-granat" />
              {miejsce ? <span><b>{miejsce.gmina}</b>, pow. {miejsce.powiat}{miejsce.demo && <> <Demo /></>}</span>
                : odp.kod ? <span>Kodu {odp.kod} nie mamy jeszcze w bazie – na następnym ekranie możesz podać gminę lub powiat. Wynik na razie bez cen montażu i instalatora.</span>
                : <span>Bez lokalizacji – wynik bez cen montażu i instalatora. <button type="button" className="link" onClick={() => setKrok(KROKI.length - 1)}>Dodaj kod pocztowy</button></span>}
            </p>
            {miejsce && (
              <p className="mt-1 text-sm">
                {miejsce.instalator
                  ? <>W Twoim powiecie działa <b>{miejsce.instalator.nazwa}</b>{miejsce.instalator.miasto ? `, ${miejsce.instalator.miasto}` : ""}{miejsce.instalator.demo && <> <Demo /></>}.</>
                  : <>W Twoim powiecie nie mamy jeszcze sprawdzonego instalatora. Wyślij sobie kartę domu – a jeśli zamówisz oględziny, firmę dobierzemy ręcznie, zanim ktokolwiek zadzwoni.</>}
              </p>
            )}

            {/* Jeden wyraźny wybór: lead (oględziny) albo e-mail (karta domu). Afiliacja – osobno, niżej. */}
            <div className="mt-5 grid gap-3 sm:grid-cols-2" role="group" aria-label="Co dalej">
              <div className="flex flex-col rounded-2xl border-2 border-zar bg-zar/5 p-4">
                <Link href={`/zapytanie?${parametry}&zrodlo=przewodnik`} onClick={() => zdarzenieLejka("FORMULARZ_OTWARTY")} className="przycisk w-full text-base">Umów bezpłatne oględziny <Ikona nazwa="strzalka" /></Link>
                <p className="mt-2 text-sm text-pomocniczy">Jeden instalator z Twojego powiatu, w wybranej przez Ciebie porze. Dane domu już wpiszemy.</p>
              </div>
              <div className="flex flex-col rounded-2xl border-2 border-popiol p-4">
                <button type="button" aria-expanded={karta} aria-controls="pcm-karta" onClick={() => setKarta((x) => !x)} className="przycisk-drugi w-full text-base"><Ikona nazwa="dokument" className="h-5 w-5" /> Wyślij mi kartę domu (PDF)</button>
                <p className="mt-2 text-sm text-pomocniczy">Na e-mail, bez telefonu. Pokażesz ją domownikom albo instalatorowi.</p>
              </div>
            </div>
            {karta && (
              <div id="pcm-karta" className="mt-3 rounded-2xl bg-biel p-4">
                <FormularzKartyDomu parametry={parametry} zgodaMarketing={zgodaMarketing} linkPdf={`/api/karta-domu?${parametry}`} />
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1">
              {przyciskWstecz(() => setKrok(0), "Zmień odpowiedzi")}
              <button type="button" onClick={() => setSuwaki(true)} className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-granat hover:underline"><Ikona nazwa="porownaj" className="h-4 w-4" /> Dopracuj suwakami</button>
              <Link href={`/dobor/wynik?${parametry}`} className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-granat underline-offset-4 hover:underline">Pełny wynik z wyceną zestawu <Ikona nazwa="strzalka" className="h-4 w-4" /></Link>
            </div>

            <details className="group mt-4 border-t border-popiol pt-3">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between font-semibold">
                {lista.length > 0 ? "3 propozycje urządzeń dla Twojego domu" : "Propozycje urządzeń"}
                <span className="text-xl text-granat transition group-open:rotate-45" aria-hidden="true">+</span>
              </summary>
              {lista.length > 0 ? (
                <div className="mt-2 grid gap-2.5 sm:grid-cols-3">
                  {lista.map((p, i) => (
                    <Link key={p.slug} href={`/produkty/${p.slug}`} className={`flex flex-col gap-1 rounded-2xl border-2 p-3.5 transition hover:-translate-y-0.5 ${i === 0 ? "border-dotacja bg-dotacja/5" : "border-popiol hover:border-plomien"}`}>
                      <span className={`text-xs font-bold ${i === 0 ? "text-dotacja" : "text-pomocniczy"}`}>{i === 0 ? "Pierwsza propozycja" : p.kategoriaNazwa}</span>
                      <span className="font-semibold leading-tight">{p.nazwa}</span>
                      <span className="font-naglowek text-xl font-extrabold">{p.cenaOd != null ? <><span className="text-sm font-medium text-pomocniczy">od </span>{kwota(p.cenaOd)}</> : <span className="text-base">wycena po kontakcie</span>}</span>
                      <span className="text-sm text-pomocniczy">{p.mocKw != null ? `${kw(p.mocKw)} · ` : ""}{p.listaZum === "tak" ? "lista ZUM" : p.kategoriaNazwa}{p.demo && <> <Demo /></>}</span>
                    </Link>
                  ))}
                </div>
              ) : null}
              {lista.length > 0 && (
                <PasmoMocy
                  className="mt-4"
                  tytul="Pasmo mocy: Twój dom a propozycje"
                  zapotrzebowanie={zakres ? { min: zakres.od, max: zakres.do, wartosc: moc } : null}
                  modele={lista.map((p) => ({ id: p.slug, nazwa: p.nazwa, technologia: technologiaZKategorii(p.kategoria), mocMin: p.zakresMocy?.[0] ?? null, mocMax: p.zakresMocy?.[1] ?? p.mocKw ?? null, href: `/produkty/${p.slug}`, demo: p.demo }))}
                />
              )}
              {lista.length > 0 ? null : <p className="mt-2 text-sm text-pomocniczy">{moc == null ? "Propozycje pokażemy, gdy moc będzie policzona." : "W katalogu nie ma jeszcze modelu z zakresem mocy dla Twojego domu. Instalator dobierze urządzenie po oględzinach."}</p>}
              <p className="mt-2 text-xs text-pomocniczy">Kolejność wg Twojego priorytetu i danych z kart producentów – płatne wyróżnienia na nią nie wpływają. Ceny to najniższe oferty sklepów, bez montażu.</p>
            </details>
            <details className="group border-t border-popiol pt-3">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between font-semibold">
                Gdzie kupić samo urządzenie
                <span className="text-xl text-granat transition group-open:rotate-45" aria-hidden="true">+</span>
              </summary>
              <p className="mt-2 text-sm text-pomocniczy">Urządzenie bez montażu kupisz w sklepie – oferty pokazujemy na stronie modelu z oznaczeniem „link partnerski” (sklep może zapłacić nam prowizję). To osobna ścieżka: nie wysyła zapytania do instalatora i nie zmienia kolejności propozycji.</p>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                {lista.map((p) => <Link key={p.slug} href={`/produkty/${p.slug}`} className="link">{p.nazwa}</Link>)}
                <Link href="/porownaj" className="link">Porównaj modele</Link>
              </div>
            </details>
          </>
        )}
      </div>
    </div>
    <div id="pasujace" className="scroll-mt-32">
      {moc != null && pokaz && (
        <section className="mt-6 rounded-[24px] bg-white p-5 text-granat md:p-7" aria-labelledby="pcm-pasujace">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h2 id="pcm-pasujace" className="text-2xl md:text-3xl">Modele pasujące do {kw(moc)}</h2>
            <span className="text-sm text-pomocniczy">{ilePasuje} {odmianaModeli(ilePasuje)} wg zakresu mocy z karty producenta</span>
          </div>
          {ilePasuje > 0 ? (
            <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {pasujace.slice(0, 8).map((p) => (
                <li key={p.slug}>
                  <Link href={`/produkty/${p.slug}`} className="flex h-full flex-col gap-1 rounded-2xl border-2 border-popiol p-4 transition hover:border-plomien">
                    <span className="text-xs font-bold text-pomocniczy">{p.kategoriaNazwa}</span>
                    <span className="font-semibold leading-tight">{p.nazwa}</span>
                    <span className="mt-auto pt-2 font-naglowek text-lg font-extrabold">{p.cenaOd != null ? <><span className="text-sm font-medium text-pomocniczy">od </span>{kwota(p.cenaOd)}</> : <span className="text-base">wycena po kontakcie</span>}</span>
                    <span className="text-sm text-pomocniczy">{p.zakresMocy ? `${kw(p.zakresMocy[0])} – ${kw(p.zakresMocy[1])}` : p.mocKw != null ? kw(p.mocKw) : ""}{p.listaZum === "tak" ? " · lista ZUM" : ""}{p.demo && <> <Demo /></>}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <p className="mt-3 text-pomocniczy">W katalogu nie ma jeszcze modelu z zakresem mocy dla Twojego domu.</p>}
          <div className="mt-4 flex flex-wrap gap-4">
            {ilePasuje > 8 && <Link href="/porownaj" className="link">Zobacz wszystkie w porównywarce</Link>}
            <button type="button" className="link" onClick={() => setPokaz(false)}>Zwiń listę</button>
          </div>
        </section>
      )}
    </div>
    </>
  );
}
