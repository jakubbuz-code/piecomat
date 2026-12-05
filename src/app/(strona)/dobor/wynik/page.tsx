import type { Metadata } from "next";
import Link from "next/link";
import { KATEGORIE_WYNIKU, wycenaZParametrow } from "@/lib/wycenaZParametrow";
import { kategorie } from "@/lib/demo/katalog";
import { przedzialyRokuBudowy } from "@/lib/konfiguracja";
import { etykietyDomu, parametryPubliczne, zParametrami } from "@/lib/parametry";
import { regulaDlaKlienta } from "@/lib/dotacje/reguly";
import { etykietaKlasy } from "@/lib/zestawy";
import { KartaZestawu } from "@/components/KartaZestawu";
import { SzacunekDotacjiDoboru } from "@/components/SzacunekDotacjiDoboru";
import { Kontener, Uwaga } from "@/components/ui/Sekcja";
import { Demo, DoWeryfikacji, Odznaka, Partner } from "@/components/ui/Odznaka";
import { Ikona } from "@/components/ui/Ikona";
import { kw } from "@/lib/format";
import { ZdarzenieSciezki } from "@/components/ZdarzenieSciezki";

export const metadata: Metadata = { title: "Wynik doboru", robots: { index: false } };

type SP = Record<string, string | string[] | undefined>;

const ofertyDodatkowe = [
  { warunek: (k: string) => k.startsWith("pompa"), tytul: "Fotowoltaika do pompy ciepła", opis: "Własny prąd obniża koszt ogrzewania pompą." },
  { warunek: (k: string) => k === "kociol-pellet", tytul: "Pellet w abonamencie", opis: "Dostawy pelletu przed sezonem, bez szukania." },
  { warunek: (_k: string, ocieplenie?: string) => ocieplenie === "brak", tytul: "Termomodernizacja", opis: "Ocieplenie zmniejsza potrzebną moc i rachunki." },
];

export default async function Wynik({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { dane, wynik, lok, wybrana, rekomendowana, klasa, komin, inst, zestaw, przepisyKategorii, przepisyWybranej, regulaDotacji } = await wycenaZParametrow(sp);
  const kategorieA = kategorie.filter((k) => (KATEGORIE_WYNIKU as readonly string[]).includes(k.slug));
  const niedozwolona = przepisyWybranej.status === "niedozwolone";
  const paliwoStale = !wybrana.startsWith("pompa");
  const rok = przedzialyRokuBudowy.find((p) => p.klucz === dane.rokBudowy)?.etykieta ?? "nie wiem";
  const linkZapytania = `/zapytanie?${zParametrami(sp, { kat: wybrana, wersja: klasa, ...(zestaw ? { produkt: zestaw.produkt.slug } : {}) })}`;

  return (
    <Kontener className="pt-6 md:pt-10 lg:pb-4">
      <ZdarzenieSciezki etap="WYNIK" kategoria={rekomendowana} wojewodztwo={lok?.wojewodztwo ?? null} />
      <div className="grid gap-5 lg:grid-cols-[1fr_440px] lg:grid-rows-[auto_1fr] lg:gap-x-8 lg:gap-y-6">
        <div className="space-y-5 lg:col-start-1 lg:row-start-1">
          <section className="rounded-[24px] bg-granat p-6 text-biel md:p-8">
            <p className="text-sm font-bold tracking-[0.12em] text-plomien uppercase">Twój wynik doboru</p>
            <h1 className="mt-3 text-lg font-semibold tracking-normal text-biel/85 font-sans">Zapotrzebowanie na moc grzewczą</h1>
            {wynik.mocKw != null ? (
              <p className="mt-1 font-naglowek text-[clamp(4.5rem,3rem+5vw,7rem)] leading-[0.95] font-extrabold tracking-[-0.05em] text-biel">
                {wynik.mocKw.toLocaleString("pl-PL")}<span className="ml-2 text-[0.42em] tracking-[-0.02em] text-plomien">kW</span>
              </p>
            ) : (
              <p className="mt-2 font-naglowek text-4xl font-extrabold text-biel">do weryfikacji{wynik.zakresWskaznikowyKw && <span className="mt-1 block text-lg font-semibold text-biel/75">przedział {kw(wynik.zakresWskaznikowyKw[0])} – {kw(wynik.zakresWskaznikowyKw[1])}</span>}</p>
            )}
            <p className="mt-4 text-sm leading-relaxed text-biel/75">
              C.O.: {kw(wynik.mocCoKw)} (metoda wskaźnikowa: {kw(wynik.mocWskaznikowaKw)}
              {wynik.mocZuzyciaKw != null && <>, z rocznego zużycia: {kw(wynik.mocZuzyciaKw)}</>})
              {" · "}C.W.U.: {wynik.cwu.mocKw == null ? "moc do weryfikacji" : `+${kw(wynik.cwu.mocKw)}`}, zasobnik {wynik.cwu.zasobnikL == null ? "do weryfikacji" : `${wynik.cwu.zasobnikL} l`}
              {" · "}temperatura zasilania: {wynik.temperaturaZasilania === "do_weryfikacji" ? "do weryfikacji" : wynik.temperaturaZasilania}
            </p>
            <div className="mt-4 flex flex-wrap gap-2"><Odznaka rodzaj="weryfikacja">wartości uśrednione zatwierdzane przez nadzór</Odznaka>{(lok?.demo || wynik.demo) && <span className="rounded-full ring-1 ring-biel/50"><Demo /></span>}</div>
            {wynik.doWeryfikacji && (
              <div className="mt-4"><Uwaga rodzaj="ostrzezenie">{wynik.powodyWeryfikacji.join(" ")}</Uwaga></div>
            )}
          </section>

          <section className="karta p-5 md:p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="flex items-center gap-2.5 text-xl"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-biel text-zar"><Ikona nazwa="dom" /></span>Twój dom</h2>
              <Link className="inline-flex min-h-12 items-center gap-1.5 rounded-przycisk border border-ramka px-4 text-sm font-semibold text-zar hover:border-zar" href={`/dobor?${zParametrami(sp, {})}`}>zmień</Link>
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
              {[
                ["Lokalizacja", lok ? `${lok.gmina}, pow. ${lok.powiat}` : "kod nierozpoznany"],
                ["Metraż", dane.metraz ? `${dane.metraz} m²` : "nie wiem"],
                ["Rok budowy", rok],
                ["Ocieplenie", etykietyDomu.ocieplenie[dane.ocieplenie]],
                ["Ogrzewanie", etykietyDomu.ogrzewanie[dane.ogrzewanie]],
                ["Osoby (C.W.U.)", dane.osoby ?? "nie wiem"],
              ].map(([t, w]) => (
                <div key={t} className="rounded-xl bg-biel px-3 py-2.5"><dt className="text-xs text-pomocniczy">{t}</dt><dd className="mt-0.5 font-semibold leading-snug">{w}</dd></div>
              ))}
            </dl>
            {wynik.zalozenia.length > 0 && (
              <details className="mt-4 text-sm">
                <summary className="cursor-pointer font-semibold text-zar">Co założyliśmy ({wynik.zalozenia.length})</summary>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-pomocniczy">{wynik.zalozenia.map((z) => <li key={z}>{z}</li>)}</ul>
              </details>
            )}
            {wynik.sugestie.length > 0 && wybrana.startsWith("pompa") && (
              <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-pomocniczy">{wynik.sugestie.map((z) => <li key={z}>{z}</li>)}</ul>
            )}
            {!lok?.strefa && <p className="mt-3 text-xs text-pomocniczy">Strefa klimatyczna: do weryfikacji (tabela z normy do uzupełnienia).</p>}
          </section>

        </div>
        <aside className="space-y-4 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-start">
          <div>
            <p className="mb-2 text-sm font-semibold text-pomocniczy">Wersja zestawu</p>
            <nav className="grid grid-cols-3 gap-1 rounded-[14px] border border-ramka bg-white p-1.5" aria-label="Wersja zestawu">
              {(["budzet", "srednia", "premium"] as const).map((k) => (
                <Link key={k} href={`?${zParametrami(sp, { wersja: k })}`} aria-current={k === klasa ? "page" : undefined} className={`flex min-h-12 items-center justify-center rounded-[10px] text-center font-semibold transition-colors ${k === klasa ? "bg-granat text-biel" : "text-granat hover:bg-biel"}`}>{etykietaKlasy[k]}</Link>
              ))}
            </nav>
          </div>
          {niedozwolona && (
            <Uwaga rodzaj="ostrzezenie"><strong>Niedozwolone w Twoim regionie.</strong> Przepisy antysmogowe: {przepisyWybranej.powod}. Nie polecamy tego zestawu – pokazujemy go tylko informacyjnie.</Uwaga>
          )}
          {przepisyWybranej.status === "do_weryfikacji" && <Uwaga rodzaj="ostrzezenie">Przepisy antysmogowe: {przepisyWybranej.powod}.</Uwaga>}
          {zestaw ? (
            <KartaZestawu z={zestaw} linkZapytania={linkZapytania} />
          ) : (
            <div className="karta p-6">
              <DoWeryfikacji />
              <p className="mt-3">{wynik.mocKw == null ? "Moc do weryfikacji – nie dobieramy zestawu automatycznie. Instalator przygotuje zestaw po oględzinach lub rozmowie." : `Brak urządzenia w tej wersji z mocą od ${wynik.mocKw} kW w naszej bazie. Instalator przygotuje zestaw po kontakcie.`}</p>
              <Link href={linkZapytania} className="przycisk mt-4 w-full">Zamów wycenę od instalatora</Link>
            </div>
          )}
          <a href={`/api/wycena/pdf?${zParametrami(sp, { kat: wybrana, wersja: klasa })}`} className="przycisk-drugi w-full" download>
            <Ikona nazwa="dokument" className="h-5 w-5" /> Pobierz wycenę (PDF)
          </a>
          <SzacunekDotacjiDoboru regula={regulaDlaKlienta(regulaDotacji)} kategoria={zestaw?.produkt.kategoria ?? wybrana} listaZum={zestaw?.produkt.listaZum} koszt={zestaw?.suma ?? null} />
          <div className="karta p-5 md:p-6">
            <p className="text-xs font-semibold tracking-wide text-pomocniczy uppercase">Rekomendowany instalator dla Twojego powiatu</p>
            {inst ? (
              <div className="mt-3 flex items-center gap-3">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-granat text-plomien"><Ikona nazwa="narzedzia" /></span>
                <div><p className="font-semibold">{inst.nazwa} {inst.demo && <Demo />}</p><p className="text-sm text-pomocniczy">{inst.miasto} · sprawdzony przez Piecomat</p></div>
              </div>
            ) : (
              <p className="mt-2 text-sm text-pomocniczy">Dobierzemy instalatora ręcznie i oddzwonimy.</p>
            )}
          </div>
        </aside>
        <div className="space-y-6 lg:col-start-1 lg:row-start-2">
          <section>
            <h2 className="mb-3 text-xl">Rodzaj źródła ciepła</h2>
            <div className="flex flex-wrap gap-2">
              {kategorieA.map((k) => {
                const zakaz = przepisyKategorii[k.slug]?.status === "niedozwolone";
                return (
                  <Link key={k.slug} href={`?${zParametrami(sp, { kat: k.slug })}`} className={`inline-flex min-h-12 items-center gap-1.5 rounded-full border px-4 text-sm font-semibold ${k.slug === wybrana ? "border-granat bg-granat text-biel" : zakaz ? "border-amber-300 bg-amber-50 text-amber-900" : "border-ramka bg-white hover:border-zar"}`}>
                    {k.nazwa}{k.slug === rekomendowana && <span className="text-xs font-normal opacity-80">· polecane</span>}{zakaz && <span className="text-xs font-normal">· niedozwolone w regionie</span>}
                  </Link>
                );
              })}
            </div>
            {Object.entries(przepisyKategorii).some(([, w]) => w.status === "niedozwolone") && (
              <p className="mt-3 text-sm text-pomocniczy">Urządzeń niedozwolonych w Twoim regionie (przepisy antysmogowe) nie polecamy – możesz je obejrzeć, ale tylko z ostrzeżeniem.</p>
            )}
            <p className="mt-3 text-sm"><Link className="link" href={`/porownaj/zrodla-ciepla?${zParametrami(sp, {})}`}>Porównaj koszty tych technologii dla Twojego domu</Link></p>
          </section>

          {paliwoStale && (
            <form className="karta flex flex-wrap items-end gap-3 p-5" method="get">
              {Object.entries(parametryPubliczne(sp)).filter(([k]) => k !== "komin").map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
              <div className="min-w-56 flex-1">
                <label htmlFor="komin" className="etykieta">Jaki masz komin?</label>
                <select id="komin" name="komin" defaultValue={komin} className="pole">
                  {Object.entries(etykietyDomu.komin).map(([w, e]) => <option key={w} value={w}>{e}</option>)}
                </select>
              </div>
              <button className="przycisk-drugi" type="submit">Uwzględnij</button>
              <p className="w-full text-xs text-pomocniczy">Porównamy go z wymaganiami producenta. Elementy obowiązkowe dodamy do zestawu, zalecane pokażemy osobno.</p>
            </form>
          )}

          <section className="karta p-5">
            <p className="mb-3 text-sm font-semibold">Oferty dodatkowe</p>
            <div className="grid gap-3 sm:grid-cols-2">
              {ofertyDodatkowe.filter((o) => o.warunek(wybrana, dane.ocieplenie)).map((o) => (
                <div key={o.tytul} className="rounded-2xl border border-ramka p-4">
                  <Partner /><p className="mt-2 font-semibold">{o.tytul}</p><p className="text-sm text-pomocniczy">{o.opis}</p>
                </div>
              ))}
            </div>
            <p className="mt-3 text-xs text-pomocniczy">Oferty partnerów nie wpływają na dobór ani ocenę urządzeń.</p>
          </section>
        </div>

      </div>

      {/* Przyklejony przycisk na telefonie */}
      <div data-przyklejony className="fixed inset-x-0 bottom-0 z-30 border-t border-ramka bg-white/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-12px_30px_-20px_rgba(23,32,51,0.5)] backdrop-blur lg:hidden">
        <Link href={linkZapytania} className="przycisk min-h-14 w-full text-base">Zamów wycenę od instalatora <Ikona nazwa="strzalka" /></Link>
      </div>
    </Kontener>
  );
}
