import type { Metadata } from "next";
import Link from "next/link";
import { Kontener, NaglowekStrony, Uwaga } from "@/components/ui/Sekcja";
import { Demo, DoWeryfikacji, ListaZum, Odznaka, Partner, ZDotacja } from "@/components/ui/Odznaka";
import { DemoOznaczenie, Przypis, Szacunek, Wartosc } from "@/components/ui/StanDanych";
import { Ikona, nazwyIkon } from "@/components/ui/Ikona";
import { PasmoMocy } from "@/components/wizualne/PasmoMocy";
import { TabliczkaZnamionowa } from "@/components/wizualne/TabliczkaZnamionowa";
import { przykladPasmaMocy, przykladTabliczki } from "@/components/wizualne/przyklady";
import { koloryTechnologii, nazwyTechnologii, type KluczTechnologiiWizualnej } from "@/components/wizualne/tokeny";

export const metadata: Metadata = { title: "Wzornik wizualny", robots: { index: false, follow: false } };

/** Wzornik systemu wizualnego (dla zespołu): kolory, przyciski, stany danych, pasmo mocy, tabliczka. Dane – demo. */
export default function Wzornik() {
  return (
    <>
      <NaglowekStrony nadtytul="Dla zespołu" tytul="Wzornik wizualny" opis="Styl „dokumentacja techniczna”: spokojne kolory, liczby o stałej szerokości, uczciwe stany danych. Wszystkie dane na tej stronie są pokazowe." />
      <Kontener className="space-y-14 pb-10">
        <section>
          <h2 className="text-2xl">Przyciski</h2>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Link href="/zapytanie" className="przycisk">Zapytaj o montaż</Link>
            <button type="button" className="przycisk-drugi">Zmień odpowiedzi</button>
            <a href="#" className="przycisk-sklep">Do sklepu <Ikona nazwa="zewnetrzny" className="h-4 w-4" /></a>
            <a href="#" className="link">Link tekstowy</a>
          </div>
          <p className="mt-3 max-w-2xl text-sm text-pomocniczy">Pomarańcz wyłącznie dla przycisków prowadzących do zapytania o montaż. Sklepy (linki partnerskie) – obrys. Linki – atrament z podkreśleniem.</p>
        </section>

        <section>
          <h2 className="text-2xl">Kolory technologii</h2>
          <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
            {(Object.keys(koloryTechnologii) as KluczTechnologiiWizualnej[]).map((k) => (
              <li key={k} className="karta p-3 text-sm">
                <span className="block h-10 rounded-md" style={{ background: koloryTechnologii[k] }} />
                <span className="mt-2 block font-semibold">{nazwyTechnologii[k]}</span>
                <span className="liczba-mono text-pomocniczy">{koloryTechnologii[k]}</span>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h2 className="text-2xl">Stany danych</h2>
          <dl className="mt-4 grid gap-x-8 gap-y-3 sm:grid-cols-[14rem_1fr]">
            <dt className="text-pomocniczy">z karty producenta</dt><dd><Wartosc wartosc={12.5} jednostka="kW" zrodlo={{ zrodlo: "karta producenta (demo)", data: "2026-12-01" }} /></dd>
            <dt className="text-pomocniczy">szacunek</dt><dd><Wartosc wartosc={2300} jednostka="zł" miejsca={0} szacunek /> · <Szacunek zrodlo="kalkulator Piecomatu">10,8 kW</Szacunek></dd>
            <dt className="text-pomocniczy">do weryfikacji</dt><dd><Wartosc wartosc={null} jednostka="kW" /> · <DoWeryfikacji>wkład kominowy</DoWeryfikacji> · <DoWeryfikacji /></dd>
            <dt className="text-pomocniczy">przypis</dt><dd>SCOP 4,6<Przypis zrodlo="karta producenta (demo)" data="2026-12-01" numer={1} /></dd>
            <dt className="text-pomocniczy">odznaki</dt><dd className="flex flex-wrap gap-2"><Demo /><ListaZum /><Partner /><ZDotacja /><Odznaka rodzaj="neutralna">neutralna</Odznaka><Odznaka rodzaj="blad">błąd</Odznaka></dd>
          </dl>
          <DemoOznaczenie className="karta mt-6 max-w-md p-5">
            <p className="font-semibold">DemoTherm Air 12</p>
            <p className="mt-1 text-sm text-pomocniczy">Karta z danymi pokazowymi – kreskowanie tła i słowo „demo” w rogu zamiast czarnych pigułek.</p>
            <p className="mt-3"><Wartosc wartosc={45490} jednostka="zł" miejsca={0} rozmiar="duzy" /></p>
          </DemoOznaczenie>
          <div className="mt-6 grid max-w-3xl gap-3">
            <Uwaga>Nota informacyjna.</Uwaga>
            <Uwaga rodzaj="ostrzezenie">Koszt zakupu do weryfikacji.</Uwaga>
            <Uwaga rodzaj="dotacja">Dotacja: kwota z dokumentów programu.</Uwaga>
          </div>
        </section>

        <section>
          <h2 className="text-2xl">Pasmo mocy</h2>
          <PasmoMocy className="mt-4" tytul="Które modele trafiają w Twój dom" {...przykladPasmaMocy} />
        </section>

        <section>
          <h2 className="text-2xl">Tabliczka znamionowa</h2>
          <div className="mt-4 grid gap-6 lg:grid-cols-2">
            <TabliczkaZnamionowa {...przykladTabliczki} />
            <TabliczkaZnamionowa
              rodzaj="urzadzenie" tytul="DemoTherm Air 12" podtytul="DemoTherm · monoblok" technologia="pompa" pieczatki={["Lista ZUM"]} demo numer="DT-AIR-12" data="2026-12-01"
              wiersze={[
                { parametr: "Zakres mocy", wartosc: "3,2–12,5", jednostka: "kW", zrodlo: { zrodlo: "karta producenta (demo)", data: "2026-12-01" } },
                { parametr: "SCOP (35°C)", wartosc: 4.6, miejsca: 2 },
                { parametr: "Zasilanie", wartosc: "3 fazy" },
                { parametr: "Głośność jedn. zewn.", wartosc: null, jednostka: "dB(A)" },
              ]}
            >
              <Link href="/zapytanie" className="przycisk w-full">Zapytaj o montaż</Link>
            </TabliczkaZnamionowa>
          </div>
        </section>

        <section>
          <h2 className="text-2xl">Ikony</h2>
          <ul className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-6 lg:grid-cols-9">
            {nazwyIkon.map((n) => (
              <li key={n} className="flex flex-col items-center gap-1.5 rounded-lg border border-ramka bg-white p-3 text-xs text-pomocniczy"><Ikona nazwa={n} className="h-6 w-6 text-granat" />{n}</li>
            ))}
          </ul>
        </section>
      </Kontener>
    </>
  );
}
