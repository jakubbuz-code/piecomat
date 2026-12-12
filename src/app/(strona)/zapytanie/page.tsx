import type { Metadata } from "next";
import Link from "next/link";
import { Kontener, NaglowekStrony } from "@/components/ui/Sekcja";
import { Demo } from "@/components/ui/Odznaka";
import { Ikona } from "@/components/ui/Ikona";
import { pobierzKatalog } from "@/lib/katalog/serwer";
import { lokalizacja } from "@/lib/regiony/serwer";
import { zMontazemOd, etykietaKlasy } from "@/lib/zestawy";
import { stawkiDoWyceny } from "@/lib/cenniki/serwer";
import { kwota } from "@/lib/format";
import { FormularzZapytania } from "./Formularz";
import { aktualneTresci } from "@/lib/zgody/serwer";
import { ZGODY_ZAPYTANIA } from "./zgody";
import { schematyDoDoboru, wspolczynnikiDoboru } from "@/lib/silnik/serwer";
import { bazaDostepna } from "@/lib/db";
import { rekomendowanyInstalator } from "@/lib/przydzialy/serwer";
import { daneZParametrow, etykietyDomu } from "@/lib/parametry";
import { dobierz } from "@/lib/dobor";
import { przedzialyRokuBudowy } from "@/lib/konfiguracja";

export const metadata: Metadata = { title: "Umów bezpłatne oględziny", robots: { index: false } };

type SP = Record<string, string | string[] | undefined>;
const pierwszy = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
/** Parametry przenoszone do zapytania (odpowiedzi przewodnika i kalkulatora, zestaw, źródło wejścia). Bez danych o dochodzie. */
const PRZEKAZYWANE = ["typ", "kat", "produkt", "wersja", "metraz", "rok", "ocieplenie", "ogrzewanie", "paliwo", "zuzycie", "osoby", "komin", "mb", "przebicia", "grzejniki", "zrodlo", "priorytet", "teraz", "okna", "wentylacja", "utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "gclid", "porownanie", "lata", "cena_prad", "cena_pellet", "cena_drewno", "cena_gaz", "cena_wegiel", "cena_olej"];

export default async function Zapytanie({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ukryte: Record<string, string> = {};
  for (const k of PRZEKAZYWANE) { const v = pierwszy(sp[k]).slice(0, 120); if (v) ukryte[k] = v; }
  const kod = pierwszy(sp.kod).slice(0, 6);
  const katalog = await pobierzKatalog();
  const p = katalog.produkt(pierwszy(sp.produkt));
  const lok = await lokalizacja(kod);
  const tresci = await aktualneTresci([...ZGODY_ZAPYTANIA]);
  const odKwoty = p && lok ? zMontazemOd(p, lok.wojewodztwo, lok.powiat, await stawkiDoWyceny(lok.wojewodztwo), await schematyDoDoboru(), katalog) : null;
  const inst = lok ? await rekomendowanyInstalator(lok.wojewodztwo, lok.powiat, pierwszy(sp.kat) || null) : null;
  // Zapamiętane odpowiedzi z przewodnika / wyniku – pokazujemy, żeby klient nie wpisywał ich drugi raz.
  const dane = daneZParametrow(sp);
  const maDom = Boolean(dane.metraz || dane.rokBudowy !== "nie_wiem");
  const wynik = maDom ? dobierz(dane, await wspolczynnikiDoboru()) : null;
  const cwu = wynik?.cwu.mocKw ?? 0;
  const zakres = wynik?.zakresWskaznikowyKw ? `${Math.floor(wynik.zakresWskaznikowyKw[0] + cwu)}–${Math.ceil(wynik.zakresWskaznikowyKw[1] + cwu)} kW` : null;
  const rok = przedzialyRokuBudowy.find((x) => x.klucz === dane.rokBudowy)?.etykieta;

  return (
    <>
      <NaglowekStrony nadtytul="Oględziny bez zobowiązań" tytul="Umów bezpłatne oględziny" opis="Wybierz porę kontaktu i podaj imię z telefonem. Twoje dane dostanie tylko jeden instalator z Twojego powiatu." />
      <Kontener className="grid grid-cols-[minmax(0,1fr)] gap-6 pb-10 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="lg:col-start-1 lg:row-start-1">
          <FormularzZapytania ukryte={ukryte} kod={kod} miejsce={lok ? `${lok.gmina}, pow. ${lok.powiat}` : null} instalator={inst ? inst.nazwa : null} pokazowy={!bazaDostepna()}
            tresci={Object.fromEntries(Object.entries(tresci).map(([k, v]) => [k, { wersja: v.wersja, tresc: v.tresc }]))} />
        </div>
        <aside className="order-first space-y-4 lg:sticky lg:top-24 lg:order-none lg:col-start-2 lg:row-start-1 lg:self-start">
          {maDom && (
            <div className="karta p-5">
              <p className="text-xs font-semibold tracking-wide text-pomocniczy uppercase">Twój dom – zapamiętaliśmy odpowiedzi</p>
              <p className="mt-2 font-naglowek text-2xl font-extrabold">{zakres ?? "moc do weryfikacji"}{wynik?.demo && <> <Demo /></>}</p>
              <p className="mt-1 text-sm text-pomocniczy">
                {[dane.metraz ? `${dane.metraz} m²` : null, rok ? `rok ${rok}` : null, dane.ocieplenie !== "nie_wiem" ? etykietyDomu.ocieplenie[dane.ocieplenie] : null, lok ? lok.gmina : null].filter(Boolean).join(" · ")}
              </p>
              <p className="mt-2 text-xs text-pomocniczy">Instalator dostanie te dane razem z zapytaniem – nie musisz ich powtarzać przez telefon.</p>
            </div>
          )}
          {p ? (
            <div className="karta p-5">
              <p className="text-xs font-semibold tracking-wide text-pomocniczy uppercase">Wybrany zestaw</p>
              <p className="mt-2 font-semibold">{p.producent} {p.model} {p.demo && <Demo />}</p>
              <p className="text-sm text-pomocniczy">{p.mocKw != null ? `Moc ${p.mocKw} kW` : "Moc: do weryfikacji"}{p.klasa ? ` · ${etykietaKlasy[p.klasa]}` : ""}</p>
              <p className="mt-3 flex justify-between text-sm"><span>Z montażem od*</span><span className="font-semibold">{kwota(odKwoty)}</span></p>
              <p className="mt-2 text-xs text-pomocniczy">* Szacunek. Wiążąca cena po oględzinach instalatora.</p>
            </div>
          ) : !maDom && (
            <div className="karta p-5 text-sm text-pomocniczy">Nie znamy jeszcze Twojego domu. Możesz umówić oględziny od razu albo najpierw <Link href="/#przewodnik" className="link">odpowiedzieć na 6 pytań</Link> – instalator dostanie gotowe dane.</div>
          )}
          {ukryte.porownanie === "1" && <div className="karta p-5 text-sm"><p className="font-semibold">Porównanie źródeł ciepła</p><p className="mt-1 text-pomocniczy">Dołączymy je do zapytania jako PDF – instalator zobaczy te same założenia.</p></div>}
          <div className="karta hidden p-5 text-sm lg:block">
            <p className="font-semibold text-granat">Co się stanie po wysłaniu</p>
            <ol className="mt-3 space-y-3 text-pomocniczy">
              <li className="flex gap-2.5"><Ikona nazwa="tarcza" className="mt-0.5 h-4 w-4 shrink-0 text-zar" /><span>Sprawdzamy zapytanie i przekazujemy je <b className="text-granat">jednemu</b> instalatorowi z powiatu{inst ? ` (${inst.nazwa})` : ""}.</span></li>
              <li className="flex gap-2.5"><Ikona nazwa="telefon" className="mt-0.5 h-4 w-4 shrink-0 text-zar" /><span>Dzwoni do Ciebie instalator – w porze, którą wybierzesz.</span></li>
              <li className="flex gap-2.5"><Ikona nazwa="narzedzia" className="mt-0.5 h-4 w-4 shrink-0 text-zar" /><span>Na oględzinach instalator potwierdza moc, zestaw i cenę. Decyzja należy do Ciebie.</span></li>
            </ol>
          </div>
        </aside>
      </Kontener>
    </>
  );
}
