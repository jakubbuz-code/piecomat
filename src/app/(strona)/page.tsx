import Link from "next/link";
import { Ikona } from "@/components/ui/Ikona";
import { Kontener } from "@/components/ui/Sekcja";
import { DomCieplo } from "@/components/ilustracje/DomCieplo";
import { Partner } from "@/components/ui/Odznaka";
import { przedzialyRokuBudowy } from "@/lib/konfiguracja";
import type { Metadata } from "next";
import { JsonLd } from "@/components/JsonLd";
import { organizacjaJsonLd } from "@/lib/seo";

export const metadata: Metadata = {
  description: "Dobierz pompę ciepła, pellet, drewno lub gaz do swojego domu. Zobacz zestaw według schematu producenta, koszt z montażem i szacunek dotacji.",
};

const kafelki = [
  { href: "/porownaj/pompa-ciepla-powietrze-woda", ikona: "pompa", nazwa: "Pompa ciepła", opis: "powietrze-woda, gruntowa" },
  { href: "/porownaj/kociol-pellet", ikona: "plomien", nazwa: "Kocioł na pellet", opis: "automatyczny, z zasobnikiem" },
  { href: "/porownaj/kociol-zgazowujacy-drewno", ikona: "drewno", nazwa: "Kocioł na drewno", opis: "zgazowujący, hybrydowy" },
  { href: "/porownaj/kociol-gazowy", ikona: "gaz", nazwa: "Kocioł gazowy", opis: "kondensacyjny" },
  { href: "/porownaj/klimatyzacja-split", ikona: "klima", nazwa: "Klimatyzacja z grzaniem", opis: "split, multi-split" },
  { href: "/nie-wiem", ikona: "pytanie", nazwa: "Nie wiem, co wybrać", opis: "5 pytań i podpowiemy", wyroznienie: true },
];

const kroki = [
  { n: "01", t: "Opisz dom", o: "Kod pocztowy, metraż, rok budowy i kilka prostych pytań. Gdy czegoś nie wiesz, przyjmiemy wartość uśrednioną." },
  { n: "02", t: "Zobacz zestaw i koszt", o: "Moc, urządzenie, osprzęt według schematu producenta, montaż i szacunek dotacji w trzech wersjach." },
  { n: "03", t: "Instalator sprawdza i dzwoni", o: "Sprawdzony instalator z Twojego powiatu weryfikuje konfigurację i przygotowuje wiążącą ofertę." },
];

const zaufanie = [
  { ikona: "dokument", t: "Dane z kart technicznych producentów", o: "Moc, parametry i osprzęt ze źródłowych dokumentów." },
  { ikona: "komin", t: "Wymagania kominowe według producenta", o: "Elementy obowiązkowe trafiają do zestawu." },
  { ikona: "klodka", t: "Bez rejestracji", o: "Wynik zobaczysz bez zakładania konta." },
  { ikona: "tarcza", t: "Niezależny serwis", o: "Nie jesteśmy programem rządowym ani NFOŚiGW." },
];

const zysk = [
  "Zapytania z pełną konfiguracją, listą materiałów i wyceną",
  "Do Twojej strony, CRM-u albo na e-mail",
  "Ty ustalasz obszar działania i swój cennik prac",
];

const nadtytul = "mb-3 text-sm font-bold tracking-[0.12em] text-zar uppercase";
const naglowekSekcji = "text-[clamp(2rem,1.2rem+2.6vw,3rem)] leading-[1.05] tracking-[-0.03em]";

export default function StronaGlowna() {
  return (
    <>
      <JsonLd dane={organizacjaJsonLd()} />
      {/* Pierwszy ekran */}
      <section className="overflow-hidden">
        <div className="mx-auto grid max-w-[1240px] items-center gap-10 px-4 pt-7 pb-14 md:pt-14 lg:grid-cols-[1.2fr_1fr] lg:gap-10 lg:pt-16 lg:pb-20">
          <div>
            <p className="mb-5 inline-flex items-center gap-2 rounded-full bg-granat px-3.5 py-1.5 text-sm font-semibold text-biel">
              <span className="h-2 w-2 rounded-full bg-plomien" /> Dobierz. Policz. Ogrzej.
            </p>
            <h1 className="text-[clamp(2.35rem,1.2rem+3.4vw,3.65rem)] leading-[1.02] tracking-[-0.04em]">
              Dobierz ogrzewanie i&nbsp;poznaj koszt z&nbsp;montażem <span className="text-zar">w&nbsp;3&nbsp;minuty</span>
            </h1>
            <p className="mt-4 max-w-xl leading-relaxed text-pomocniczy md:mt-5 md:text-xl">
              Pompa ciepła, pellet, drewno czy gaz. Zobacz zestaw według schematu producenta, cenę z&nbsp;montażem i&nbsp;szacunek dotacji.
            </p>

            <form action="/dobor" method="get" className="mt-6 rounded-[24px] bg-granat p-5 text-biel shadow-[0_30px_60px_-30px_rgba(23,32,51,0.6)] md:p-7">
              <div className="flex items-baseline justify-between gap-3">
                <p className="font-naglowek text-xl font-extrabold text-biel md:text-2xl">Zacznij od trzech pytań</p>
                <p className="hidden text-sm text-biel/70 sm:block">bez rejestracji</p>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-[1fr_1fr_1.2fr] md:mt-5 md:gap-4">
                <div>
                  <label htmlFor="kod" className="etykieta text-biel">Kod pocztowy</label>
                  <input id="kod" name="kod" className="pole border-transparent" inputMode="numeric" placeholder="np. 32-020" pattern="\d{2}-\d{3}" autoComplete="postal-code" />
                </div>
                <div>
                  <label htmlFor="metraz" className="etykieta text-biel">Metraż (m²)</label>
                  <input id="metraz" name="metraz" className="pole border-transparent" inputMode="numeric" type="number" min={20} max={1000} placeholder="np. 140" />
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label htmlFor="rok" className="etykieta text-biel">Rok budowy</label>
                  <select id="rok" name="rok" className="pole border-transparent" defaultValue="">
                    <option value="" disabled>Wybierz</option>
                    {przedzialyRokuBudowy.map((p) => <option key={p.klucz} value={p.klucz}>{p.etykieta}</option>)}
                    <option value="nie_wiem">Nie wiem</option>
                  </select>
                </div>
              </div>
              <button className="przycisk mt-5 min-h-14 w-full text-base md:text-lg" type="submit">Dobierz ogrzewanie <Ikona nazwa="strzalka" /></button>
              <p className="mt-3 text-center text-sm text-biel/70">Kolejne 4 pytania w następnym kroku. Każde z&nbsp;opcją „nie wiem”.</p>
            </form>
          </div>

          <div className="relative mx-auto w-full max-w-[540px]">
            <DomCieplo className="h-auto w-full" />
            <ul className="pointer-events-none absolute inset-0 hidden text-sm font-semibold sm:block" aria-hidden="true">
              <li className="absolute top-[3%] left-0 flex items-center gap-2 rounded-full border border-ramka bg-white px-3.5 py-2 shadow-sm"><Ikona nazwa="prad" className="h-4 w-4 text-zar" /> Moc w kW dla Twojego domu</li>
              <li className="absolute bottom-[1%] left-0 flex items-center gap-2 rounded-full border border-ramka bg-white px-3.5 py-2 shadow-sm"><Ikona nazwa="narzedzia" className="h-4 w-4 text-zar" /> Zestaw wg schematu producenta</li>
              <li className="absolute top-[13%] right-0 flex items-center gap-2 rounded-full border border-ramka bg-white px-3.5 py-2 shadow-sm"><Ikona nazwa="dotacja" className="h-4 w-4 text-dotacja" /> Szacunek dotacji</li>
            </ul>
          </div>
        </div>
      </section>

      {/* Zaufanie – tylko fakty o działaniu serwisu */}
      <section className="border-y border-ramka bg-white">
        <Kontener className="grid gap-x-8 gap-y-6 py-8 sm:grid-cols-2 lg:grid-cols-4">
          {zaufanie.map((z) => (
            <div key={z.t} className="flex items-start gap-3.5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-granat text-plomien"><Ikona nazwa={z.ikona} className="h-5 w-5" /></span>
              <div>
                <p className="font-semibold leading-snug">{z.t}</p>
                <p className="mt-0.5 text-sm text-pomocniczy">{z.o}</p>
              </div>
            </div>
          ))}
        </Kontener>
      </section>

      {/* Kategorie */}
      <section className="py-16 md:py-24">
        <Kontener>
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <p className={nadtytul}>Porównaj źródła ciepła</p>
              <h2 className={naglowekSekcji}>Czym chcesz ogrzewać?</h2>
            </div>
            <Link href="/porownaj" className="link inline-flex items-center gap-1.5">Wszystkie porównania <Ikona nazwa="strzalka" className="h-4 w-4" /></Link>
          </div>
          <div className="mt-10 grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-3">
            {kafelki.map((k) => (
              <Link
                key={k.href}
                href={k.href}
                className={`group relative flex min-h-40 flex-col justify-between gap-4 rounded-[22px] border p-4 transition duration-200 hover:-translate-y-1 hover:shadow-[0_18px_40px_-24px_rgba(23,32,51,0.45)] md:min-h-48 md:p-6 ${
                  k.wyroznienie ? "border-zar bg-zar text-white hover:bg-zar-ciemny" : "border-ramka bg-white hover:border-zar"
                }`}
              >
                <span className={`flex h-14 w-14 items-center justify-center rounded-2xl md:h-16 md:w-16 ${k.wyroznienie ? "bg-white/15 text-white" : "bg-granat text-plomien"}`}>
                  <Ikona nazwa={k.ikona} className="h-7 w-7 md:h-8 md:w-8" />
                </span>
                <span>
                  <span className={`block font-naglowek text-lg leading-tight font-extrabold md:text-2xl ${k.wyroznienie ? "text-white" : ""}`}>{k.nazwa}</span>
                  <span className={`mt-1 block text-sm ${k.wyroznienie ? "text-white/85" : "text-pomocniczy"}`}>{k.opis}</span>
                </span>
                <span className={`absolute top-4 right-4 hidden h-10 w-10 items-center justify-center rounded-full transition md:flex md:top-6 md:right-6 ${k.wyroznienie ? "bg-white text-zar" : "bg-biel text-granat group-hover:bg-zar group-hover:text-white"}`}>
                  <Ikona nazwa="strzalka" className="h-5 w-5" />
                </span>
              </Link>
            ))}
          </div>
        </Kontener>
      </section>

      {/* Jak to działa */}
      <section className="border-y border-ramka bg-white py-16 md:py-24">
        <Kontener>
          <p className={nadtytul}>Jak to działa</p>
          <h2 className={`${naglowekSekcji} max-w-2xl`}>Od opisu domu do oferty instalatora</h2>
          <ol className="mt-12 grid gap-10 md:grid-cols-3 md:gap-8">
            {kroki.map((k) => (
              <li key={k.n} className="relative border-t-4 border-granat pt-6">
                <span className="absolute -top-1 left-0 h-1 w-16 bg-plomien" aria-hidden="true" />
                <span className="font-naglowek text-6xl leading-none font-extrabold tracking-[-0.05em] text-granat md:text-7xl">{k.n}</span>
                <p className="mt-5 font-naglowek text-2xl font-extrabold tracking-[-0.02em]">{k.t}</p>
                <p className="mt-3 text-lg leading-relaxed text-pomocniczy">{k.o}</p>
              </li>
            ))}
          </ol>
          <Link href="/dobor" className="przycisk mt-12 px-7">Zacznij dobór <Ikona nazwa="strzalka" /></Link>
        </Kontener>
      </section>

      {/* Pas dotacji */}
      <section className="py-16 md:py-20">
        <Kontener>
          <div className="grid gap-8 rounded-[24px] bg-dotacja p-7 text-white md:grid-cols-[auto_1fr_auto] md:items-center md:gap-10 md:p-12">
            <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/15"><Ikona nazwa="dotacja" className="h-8 w-8" /></span>
            <div>
              <p className="font-naglowek text-[clamp(1.75rem,1.1rem+2vw,2.5rem)] leading-tight font-extrabold tracking-[-0.03em] text-white">Sprawdź, ile dotacji możesz dostać</p>
              <p className="mt-3 max-w-xl text-lg text-white/90">Kalkulator na podstawie aktualnych zasad programu Czyste Powietrze. Wynik to szacunek, decyzję podejmuje fundusz.</p>
            </div>
            <Link href="/dotacje" className="inline-flex min-h-14 items-center justify-center gap-2 rounded-przycisk bg-white px-7 text-lg font-semibold text-dotacja hover:bg-biel">Policz dotację <Ikona nazwa="strzalka" /></Link>
          </div>
        </Kontener>
      </section>

      {/* Dla instalatorów – sekcja kontrastowa */}
      <section className="bg-granat py-16 text-biel md:py-24">
        <Kontener className="grid gap-10 md:grid-cols-[1.3fr_1fr] md:items-center">
          <div>
            <p className="mb-3 text-sm font-bold tracking-[0.12em] text-plomien uppercase">Dla instalatorów</p>
            <h2 className={`${naglowekSekcji} text-biel`}>Jesteś instalatorem?</h2>
            <p className="mt-4 max-w-xl text-lg text-biel/80">Otrzymuj zapytania od klientów, którzy wiedzą już, czego potrzebują. Bez przepisywania danych z telefonu.</p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link href="/dla-instalatorow/rejestracja" className="przycisk px-7">Zarejestruj firmę</Link>
              <Link href="/dla-instalatorow" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-przycisk border border-white/30 px-7 font-semibold text-biel hover:border-white/60">Jak to działa</Link>
            </div>
          </div>
          <ul className="space-y-3">
            {zysk.map((t) => (
              <li key={t} className="flex items-start gap-3 rounded-[18px] border border-white/10 bg-white/5 p-4 text-biel">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-plomien text-granat"><Ikona nazwa="check" className="h-4 w-4" /></span>
                <span className="pt-1 font-medium">{t}</span>
              </li>
            ))}
          </ul>
        </Kontener>
      </section>

      {/* Miejsce partnera */}
      <section className="pt-14">
        <Kontener>
          <div className="flex min-h-28 items-center justify-between gap-4 rounded-[20px] border border-dashed border-popiol bg-white px-6 py-5 text-pomocniczy">
            <div>
              <Partner />
              <p className="mt-2 text-sm">Miejsce partnera. Widoczne tylko, gdy trwa zatwierdzona kampania. Reklamy nie wpływają na dobór ani ranking.</p>
            </div>
            <span className="hidden text-xs md:block">slot: strona-glowna-pas</span>
          </div>
        </Kontener>
      </section>
    </>
  );
}
