"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { dobierz, type DaneDomu, type Ocieplenie, type Paliwo } from "@/lib/dobor";
import type { WspolczynnikiDoboru } from "@/lib/silnik/wspolczynniki";
import { przedzialyRokuBudowy, type PrzedzialRoku } from "@/lib/konfiguracja";
import { kw, kwota } from "@/lib/format";
import { Ikona } from "@/components/ui/Ikona";
import { Demo } from "@/components/ui/Odznaka";

/** Produkt w formie potrzebnej przewodnikowi (bez danych prywatnych, tylko to, co i tak jest publiczne). */
export interface ProduktPrzewodnika {
  slug: string;
  nazwa: string;
  kategoria: string;
  kategoriaNazwa: string;
  mocKw: number | null;
  zakresMocy: [number, number] | null;
  cenaOd: number | null;
  listaZum: "tak" | "nie" | "nieznane";
  sprawnosc: number | null;
  demo: boolean;
}

type Priorytet = "rachunki" | "zakup" | "wygoda" | "dotacja";
type Teraz = Paliwo | "brak";
interface Odpowiedzi { teraz?: Teraz; metraz: number; rok?: PrzedzialRoku | "nie_wiem"; ocieplenie?: Ocieplenie; priorytet?: Priorytet }
type Pole = "teraz" | "metraz" | "rok" | "ocieplenie" | "priorytet";
interface Opcja { w: string; e: string; o?: string; ikona?: string }
interface Krok { pole: Pole; pytanie: string; opcje?: Opcja[] }

const KLUCZ = "pcm_przewodnik_v1";

const KROKI: Krok[] = [
  { pole: "teraz", pytanie: "Czym ogrzewasz dom dziś?", opcje: [
    { w: "wegiel", e: "Węgiel lub ekogroszek", o: "stary kocioł", ikona: "plomien" },
    { w: "gaz", e: "Gaz", o: "kocioł gazowy", ikona: "gaz" },
    { w: "prad", e: "Prąd", o: "grzejniki, piec akumulacyjny", ikona: "prad" },
    { w: "pellet", e: "Pellet", o: "kocioł na pellet", ikona: "plomien" },
    { w: "drewno", e: "Drewno", o: "kocioł lub kominek", ikona: "drewno" },
    { w: "brak", e: "Nowy dom", o: "jeszcze bez ogrzewania", ikona: "dom" },
  ] },
  { pole: "metraz", pytanie: "Ile metrów ogrzewasz?" },
  { pole: "rok", pytanie: "Kiedy zbudowano dom?", opcje: [...przedzialyRokuBudowy.map((p) => ({ w: p.klucz, e: p.etykieta })), { w: "nie_wiem", e: "Nie wiem" }] },
  { pole: "ocieplenie", pytanie: "Jak dom jest ocieplony?", opcje: [
    { w: "brak", e: "Brak ocieplenia", o: "ściany bez styropianu lub wełny, stare okna" },
    { w: "czesciowe", e: "Częściowo", o: "np. tylko dach albo tylko nowe okna" },
    { w: "pelne", e: "W pełni", o: "ściany, dach i nowe okna" },
    { w: "nie_wiem", e: "Nie wiem" },
  ] },
  { pole: "priorytet", pytanie: "Co jest dla Ciebie najważniejsze?", opcje: [
    { w: "rachunki", e: "Niskie rachunki", o: "mogę więcej zapłacić na start" },
    { w: "zakup", e: "Niski koszt zakupu", o: "budżet jest ciasny" },
    { w: "wygoda", e: "Wygoda", o: "bez noszenia opału" },
    { w: "dotacja", e: "Dotacja", o: "chcę skorzystać z Czystego Powietrza" },
  ] },
];

const SZYBKIE_METRAZE = [80, 120, 160, 200, 250];

/** Kategorie bez paliwa stałego – „wygoda”. */
const BEZ_OPALU = new Set(["pompa-ciepla-powietrze-woda", "pompa-ciepla-gruntowa", "kociol-gazowy"]);

const etykieta = (pole: Pole, w: string | number | undefined): string => {
  if (w == null) return "";
  if (pole === "metraz") return `${w} m²`;
  return KROKI.find((k) => k.pole === pole)?.opcje?.find((o) => o.w === w)?.e ?? "";
};

/** Czy moc domu mieści się w zakresie mocy urządzenia (z karty producenta). Bez zakresu – moc nominalna nie mniejsza niż potrzebna. */
export function pasuje(p: ProduktPrzewodnika, mocKw: number): boolean {
  if (p.zakresMocy) return mocKw >= p.zakresMocy[0] && mocKw <= p.zakresMocy[1];
  return p.mocKw != null && p.mocKw >= mocKw;
}

/** Kolejność propozycji wg priorytetu. Bez wymyślonych wag: tylko sortowanie po danych z karty i ofert. */
export function propozycje(lista: ProduktPrzewodnika[], mocKw: number, priorytet: Priorytet | undefined): ProduktPrzewodnika[] {
  const pas = lista.filter((p) => pasuje(p, mocKw));
  const cena = (p: ProduktPrzewodnika) => p.cenaOd ?? Number.POSITIVE_INFINITY;
  const sorty: Record<Priorytet, (a: ProduktPrzewodnika, b: ProduktPrzewodnika) => number> = {
    rachunki: (a, b) => Number(b.kategoria.startsWith("pompa")) - Number(a.kategoria.startsWith("pompa")) || (b.sprawnosc ?? 0) - (a.sprawnosc ?? 0) || cena(a) - cena(b),
    zakup: (a, b) => cena(a) - cena(b),
    wygoda: (a, b) => Number(BEZ_OPALU.has(b.kategoria)) - Number(BEZ_OPALU.has(a.kategoria)) || cena(a) - cena(b),
    dotacja: (a, b) => Number(b.listaZum === "tak") - Number(a.listaZum === "tak") || cena(a) - cena(b),
  };
  const posortowane = [...pas].sort(sorty[priorytet ?? "rachunki"]);
  // Po jednym modelu z kategorii, żeby trzy propozycje były naprawdę różne.
  const wynik: ProduktPrzewodnika[] = [];
  for (const p of posortowane) if (!wynik.some((x) => x.kategoria === p.kategoria)) wynik.push(p);
  for (const p of posortowane) if (wynik.length < 3 && !wynik.includes(p)) wynik.push(p);
  return wynik.slice(0, 3);
}

export function Przewodnik({ wsp, produkty }: { wsp: WspolczynnikiDoboru; produkty: ProduktPrzewodnika[] }) {
  const [odp, setOdp] = useState<Odpowiedzi>({ metraz: wsp.domyslne.metraz ?? 140 });
  const [krok, setKrok] = useState(0);
  const [pokaz, setPokaz] = useState(false);
  const pytanieRef = useRef<HTMLHeadingElement>(null);
  const pierwszy = useRef(true);

  useEffect(() => {
    try {
      const z = JSON.parse(localStorage.getItem(KLUCZ) ?? "null") as { odp: Odpowiedzi; krok: number } | null;
      if (z?.odp) {
        // Przywrócenie postępu z localStorage (dostępne dopiero po hydratacji).
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setOdp(z.odp);
        setKrok(Math.min(Math.max(0, z.krok), KROKI.length));
      }
    } catch {}
  }, []);
  useEffect(() => { try { localStorage.setItem(KLUCZ, JSON.stringify({ odp, krok })); } catch {} }, [odp, krok]);
  useEffect(() => {
    if (pierwszy.current) { pierwszy.current = false; return; }
    pytanieRef.current?.focus();
  }, [krok]);

  const wynik = useMemo(() => {
    if (!odp.ocieplenie || !odp.rok) return null;
    const dane: DaneDomu = { kodPocztowy: "", metraz: odp.metraz, rokBudowy: odp.rok, ocieplenie: odp.ocieplenie, paliwo: odp.teraz && odp.teraz !== "brak" ? odp.teraz : "nie_wiem", zuzycie: null, ogrzewanie: "nie_wiem", osoby: null };
    return dobierz(dane, wsp);
  }, [odp, wsp]);

  const moc = wynik?.mocKw ?? null;
  const lista = useMemo(() => (moc == null ? [] : propozycje(produkty, moc, odp.priorytet)), [produkty, moc, odp.priorytet]);
  const pasujace = useMemo(() => (moc == null ? [] : produkty.filter((p) => pasuje(p, moc))), [produkty, moc]);
  const ilePasuje = pasujace.length;
  const koniec = krok >= KROKI.length;

  const parametry = new URLSearchParams({ metraz: String(odp.metraz), ...(odp.rok ? { rok: odp.rok } : {}), ...(odp.ocieplenie ? { ocieplenie: odp.ocieplenie } : {}), ...(odp.teraz && odp.teraz !== "brak" ? { paliwo: odp.teraz } : {}) }).toString();

  const wybierz = (pole: Pole, w: string) => {
    setOdp((o) => ({ ...o, [pole]: w }));
    setKrok((k) => k + 1);
  };

  const k = KROKI[krok];

  return (
    <>
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] lg:items-start lg:gap-6">
      {/* Karta domu – na telefonie skrócona, nad pytaniami */}
      <aside className="order-first rounded-[22px] border border-white/10 bg-white/5 p-4 text-biel md:p-6 lg:order-last lg:sticky lg:top-24" aria-live="polite">
        <p className="font-naglowek text-lg font-extrabold text-biel md:text-xl">Karta Twojego domu</p>
        <p className="hidden text-sm text-biel/60 md:block">Uzupełnia się z każdą odpowiedzią</p>
        <p className="mt-2 font-naglowek text-[clamp(2.5rem,1.6rem+3vw,4rem)] leading-none font-extrabold tracking-[-0.04em] whitespace-nowrap text-biel md:mt-4">
          {moc != null ? <>{moc.toLocaleString("pl-PL")}<span className="ml-1.5 text-[0.5em] text-plomien">kW</span></> : wynik ? <span className="text-3xl">do weryfikacji</span> : <>—<span className="ml-1.5 text-[0.5em] text-plomien">kW</span></>}
        </p>
        <p className="mt-1 text-sm text-biel/70">
          {wynik?.zakresWskaznikowyKw ? `przedział ${kw(wynik.zakresWskaznikowyKw[0])} – ${kw(wynik.zakresWskaznikowyKw[1])}, szacunek` : "Moc policzymy po pytaniu o ocieplenie"}
          {wynik?.demo && <> <Demo /></>}
        </p>
        <dl className="mt-5 hidden grid-cols-[auto_1fr] gap-x-4 gap-y-2 border-t border-white/10 pt-4 text-sm md:grid">
          {(["teraz", "metraz", "rok", "ocieplenie", "priorytet"] as Pole[]).map((p, i) => {
            const v = p === "metraz" ? (krok > 1 ? etykieta(p, odp.metraz) : "") : etykieta(p, odp[p] as string | undefined);
            return (
              <div key={p} className="contents">
                <dt className="text-biel/60">{["Ogrzewanie dziś", "Powierzchnia", "Rok budowy", "Ocieplenie", "Priorytet"][i]}</dt>
                <dd className={`text-right font-semibold ${v ? "text-biel" : "text-biel/30"}`}>{v || "…"}</dd>
              </div>
            );
          })}
          <dt className="text-biel/60">Ciepła woda</dt><dd className="text-right font-semibold text-biel">w pełnym doborze</dd>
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
      <div className="rounded-[24px] bg-white p-5 text-granat shadow-[0_30px_60px_-30px_rgba(0,0,0,0.6)] md:p-7">
        {!koniec ? (
          <>
            <div className="flex gap-1.5" aria-hidden="true">
              {KROKI.map((_, i) => <span key={i} className={`h-1.5 flex-1 rounded-full ${i <= krok ? "bg-plomien" : "bg-popiol"}`} />)}
            </div>
            <p className="mt-4 text-sm font-bold text-zar">Pytanie {krok + 1} z {KROKI.length}</p>
            <h2 ref={pytanieRef} tabIndex={-1} className="mt-1 text-[clamp(1.6rem,1.1rem+1.6vw,2.25rem)] leading-tight outline-none">{k.pytanie}</h2>
            {k.pole === "metraz" ? (
              <div className="mt-5">
                <p className="font-naglowek text-5xl font-extrabold tracking-[-0.03em]">{odp.metraz} m²</p>
                <label htmlFor="pcm-metraz" className="sr-only">Powierzchnia ogrzewana w m²</label>
                <input id="pcm-metraz" type="range" min={30} max={400} step={5} value={odp.metraz} onChange={(e) => setOdp((o) => ({ ...o, metraz: Number(e.target.value) }))} className="mt-3 h-10 w-full accent-[#f97316]" />
                <div className="mt-2 flex flex-wrap gap-2">
                  {SZYBKIE_METRAZE.map((m) => (
                    <button key={m} type="button" onClick={() => setOdp((o) => ({ ...o, metraz: m }))} className={`min-h-11 rounded-full border px-4 font-semibold ${odp.metraz === m ? "border-granat bg-granat text-white" : "border-popiol bg-white hover:border-plomien"}`}>{m} m²</button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {k.opcje!.map((o) => {
                  const zaznaczona = odp[k.pole] === o.w;
                  return (
                    <button key={o.w} type="button" onClick={() => wybierz(k.pole, o.w)} aria-pressed={zaznaczona}
                      className={`flex min-h-24 flex-col items-start gap-1 rounded-2xl border-2 p-3.5 text-left transition hover:-translate-y-0.5 hover:border-plomien ${zaznaczona ? "border-granat bg-biel" : "border-popiol bg-white"}`}>
                      {o.ikona && <Ikona nazwa={o.ikona} className="mb-1 h-6 w-6 text-zar" />}
                      <span className="font-semibold leading-tight">{o.e}</span>
                      {o.o && <span className="text-sm leading-snug text-pomocniczy">{o.o}</span>}
                    </button>
                  );
                })}
              </div>
            )}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              {krok > 0 ? <button type="button" onClick={() => setKrok((x) => x - 1)} className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-pomocniczy hover:text-granat"><Ikona nazwa="wstecz" className="h-4 w-4" /> Wstecz</button> : <span />}
              {k.pole === "metraz" ? <button type="button" onClick={() => setKrok((x) => x + 1)} className="przycisk px-6">Dalej <Ikona nazwa="strzalka" /></button> : <span className="text-sm text-pomocniczy">Kliknij odpowiedź, żeby przejść dalej</span>}
            </div>
          </>
        ) : (
          <>
            <p className="text-sm font-bold text-zar">Gotowe</p>
            <h2 ref={pytanieRef} tabIndex={-1} className="mt-1 text-[clamp(1.6rem,1.1rem+1.6vw,2.25rem)] leading-tight outline-none">
              {moc != null ? <>Twój dom potrzebuje ok. {kw(moc)}</> : <>Moc do weryfikacji</>}
            </h2>
            {moc == null && wynik && <p className="mt-2 text-sm text-pomocniczy">{wynik.powodyWeryfikacji.join(" ")}</p>}
            {lista.length > 0 && (
              <div className="mt-4 grid gap-2.5 sm:grid-cols-3">
                {lista.map((p, i) => (
                  <Link key={p.slug} href={`/produkty/${p.slug}`} className={`flex flex-col gap-1 rounded-2xl border-2 p-3.5 transition hover:-translate-y-0.5 ${i === 0 ? "border-dotacja bg-dotacja/5" : "border-popiol hover:border-plomien"}`}>
                    <span className={`text-xs font-bold ${i === 0 ? "text-dotacja" : "text-zar"}`}>{i === 0 ? "Pierwsza propozycja" : p.kategoriaNazwa}</span>
                    <span className="font-semibold leading-tight">{p.nazwa}</span>
                    <span className="font-naglowek text-xl font-extrabold">{p.cenaOd != null ? <><span className="text-sm font-medium text-pomocniczy">od </span>{kwota(p.cenaOd)}</> : <span className="text-base">wycena po kontakcie</span>}</span>
                    <span className="text-sm text-pomocniczy">{p.mocKw != null ? `${kw(p.mocKw)} · ` : ""}{p.listaZum === "tak" ? "lista ZUM" : p.kategoriaNazwa}{p.demo && <> <Demo /></>}</span>
                  </Link>
                ))}
              </div>
            )}
            {moc != null && lista.length === 0 && <p className="mt-3 text-sm text-pomocniczy">W katalogu nie ma jeszcze modelu z zakresem mocy dla Twojego domu. Instalator dobierze urządzenie po oględzinach.</p>}
            <p className="mt-3 text-xs text-pomocniczy">Kolejność wg Twojego priorytetu i danych z kart producentów. Ceny to najniższe oferty sklepów; wiążąca cena po weryfikacji instalatora.</p>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <button type="button" onClick={() => setKrok(0)} className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-pomocniczy hover:text-granat"><Ikona nazwa="wstecz" className="h-4 w-4" /> Zmień odpowiedzi</button>
              <div className="flex flex-wrap gap-2">
                <Link href={`/dobor?${parametry}`} className="przycisk-drugi">Dokładny dobór</Link>
                <Link href={`/dobor/wynik?${parametry}`} className="przycisk">Zestaw z montażem i dotacją <Ikona nazwa="strzalka" /></Link>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
    <div id="pasujace" className="scroll-mt-24">
      {moc != null && (pokaz || koniec) && (
        <section className="mt-6 rounded-[24px] bg-white p-5 text-granat md:p-7" aria-labelledby="pcm-pasujace">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h2 id="pcm-pasujace" className="text-2xl md:text-3xl">Modele pasujące do {kw(moc)}</h2>
            <span className="text-sm text-pomocniczy">{ilePasuje} {ilePasuje === 1 ? "model" : ilePasuje % 10 >= 2 && ilePasuje % 10 <= 4 && (ilePasuje % 100 < 12 || ilePasuje % 100 > 14) ? "modele" : "modeli"} wg zakresu mocy z karty producenta</span>
          </div>
          {ilePasuje > 0 ? (
            <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {pasujace.slice(0, 12).map((p) => (
                <li key={p.slug}>
                  <Link href={`/produkty/${p.slug}`} className="flex h-full flex-col gap-1 rounded-2xl border-2 border-popiol p-4 transition hover:border-plomien">
                    <span className="text-xs font-bold text-zar">{p.kategoriaNazwa}</span>
                    <span className="font-semibold leading-tight">{p.nazwa}</span>
                    <span className="mt-auto pt-2 font-naglowek text-lg font-extrabold">{p.cenaOd != null ? <><span className="text-sm font-medium text-pomocniczy">od </span>{kwota(p.cenaOd)}</> : <span className="text-base">wycena po kontakcie</span>}</span>
                    <span className="text-sm text-pomocniczy">{p.zakresMocy ? `${kw(p.zakresMocy[0])} – ${kw(p.zakresMocy[1])}` : p.mocKw != null ? kw(p.mocKw) : ""}{p.listaZum === "tak" ? " · lista ZUM" : ""}{p.demo && <> <Demo /></>}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <p className="mt-3 text-pomocniczy">W katalogu nie ma jeszcze modelu z zakresem mocy dla Twojego domu.</p>}
          {ilePasuje > 12 && <Link href="/porownaj" className="link mt-4 inline-block">Zobacz wszystkie w porównywarce</Link>}
        </section>
      )}
    </div>
    </>
  );
}
