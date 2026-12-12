import Link from "next/link";
import { dataGodzina, kwota } from "@/lib/format";
import { Demo, Odznaka } from "@/components/ui/Odznaka";
import { Ikona } from "@/components/ui/Ikona";
import { etykietaDostepnosci, linkPrzejscia, najstarszaAktualizacja, OFERT_NA_START, ofert, wSklepach, type Miejsce, type OfertaPubliczna, type PodsumowanieOfert } from "@/lib/gdzieKupic/oferty";

import { LinkSklepu } from "./LinkSklepu";

/**
 * Przycisk sklepu: OBRYSOWY (nie pomarańczowy) – pomarańczowe CTA jest zarezerwowane dla „Montaż z instalatorem”,
 * żeby afiliacja nie konkurowała wizualnie z doborem i zapytaniem. Link: rel="sponsored nofollow noopener", nowa karta.
 */
const KLASA_PRZYCISKU_SKLEPU = "inline-flex min-h-11 items-center justify-center gap-2 rounded-przycisk border border-granat/30 bg-white px-4 text-sm font-semibold text-granat transition-colors hover:border-granat hover:bg-biel";

/** Oznaczenie „link partnerski” przy przycisku (wymóg przejrzystości, nie tylko w podpisie). */
export const EtykietaPartnerska = () => <span className="text-[11px] font-semibold tracking-wide text-pomocniczy uppercase">link partnerski</span>;

const dostawa = (o: OfertaPubliczna) =>
  o.kosztDostawy == null ? (o.dostawaOpis ?? "koszt w sklepie") : o.kosztDostawy === 0 ? "darmowa" : `${kwota(o.kosztDostawy)}${o.dostawaOpis ? ` (${o.dostawaOpis})` : ""}`;

function Dostepnosc({ o }: { o: OfertaPubliczna }) {
  const dobra = o.dostepnosc === "DOSTEPNY" || o.dostepnosc === "DO_3_DNI";
  return <span className={dobra ? "text-dotacja" : "text-pomocniczy"}>{etykietaDostepnosci[o.dostepnosc]}</span>;
}

function Wiersz({ o, miejsce, najtansza, slug }: { o: OfertaPubliczna; miejsce: Miejsce; najtansza: boolean; slug?: string }) {
  return (
    <li className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 p-4 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1.2fr)_auto]">
      <div className="min-w-0">
        <p className="font-semibold break-words">{o.sklep}</p>
        <p className="text-xs text-pomocniczy sm:hidden">Dostawa: {dostawa(o)} · <Dostepnosc o={o} /></p>
      </div>
      <div className="text-right sm:text-left">
        <p className="font-naglowek text-xl font-extrabold whitespace-nowrap">{kwota(o.cenaBrutto)}</p>
        {najtansza && <Odznaka rodzaj="ok">najtaniej</Odznaka>}
      </div>
      <div className="hidden text-sm sm:block">
        <p>Dostawa: {dostawa(o)}</p>
        <p className="text-xs"><Dostepnosc o={o} /></p>
      </div>
      <div className="col-span-2 mt-2 flex flex-col items-stretch gap-0.5 text-center sm:col-span-1 sm:mt-0 sm:items-end">
        <LinkSklepu href={linkPrzejscia(o.id, miejsce)} slug={slug} miejsce={miejsce} className={KLASA_PRZYCISKU_SKLEPU}>
          Przejdź do sklepu <Ikona nazwa="strzalka" className="h-4 w-4" />
          <span className="sr-only"> {o.sklep} (otwiera się w nowej karcie, link partnerski)</span>
        </LinkSklepu>
        <EtykietaPartnerska />
      </div>
    </li>
  );
}

/** Podpis pod ofertami: skąd ceny, z kiedy i że to linki partnerskie, które nie wpływają na kolejność. */
export function PodpisOfert({ oferty }: { oferty: OfertaPubliczna[] }) {
  const od = najstarszaAktualizacja(oferty);
  return (
    <p className="text-xs text-pomocniczy">
      Ceny brutto ze sklepów{od ? <>, aktualizacja: {dataGodzina(od)}</> : null}. Sortujemy wyłącznie po cenie. Linki są partnerskie:
      za przejście lub zakup Piecomat może otrzymać prowizję od sklepu, co nie zmienia ceny ani kolejności. Oferty niepotwierdzone przez sklep w ostatnim czasie
      i niedostępne ukrywamy. Cenę i warunki sprawdź w sklepie przed zakupem. <Link href="/jak-zarabiamy" className="underline underline-offset-2">Jak zarabiamy</Link>
    </p>
  );
}

/**
 * Tabela „Gdzie kupić” – oferty już przefiltrowane (aktualne) i posortowane po cenie.
 * Pokazujemy 3, reszta po rozwinięciu (bez JavaScriptu: <details>).
 */
export function TabelaOfert({ oferty, miejsce, naStart = OFERT_NA_START, slug }: { oferty: OfertaPubliczna[]; miejsce: Miejsce; naStart?: number; slug?: string }) {
  if (!oferty.length) return null;
  const pierwsze = oferty.slice(0, naStart), reszta = oferty.slice(naStart);
  const najtanszaId = oferty.length > 1 ? oferty[0].id : null;
  return (
    <div className="space-y-2">
      <ul className="karta divide-y divide-ramka">
        {pierwsze.map((o) => <Wiersz key={o.id} o={o} miejsce={miejsce} najtansza={o.id === najtanszaId} slug={slug} />)}
      </ul>
      {reszta.length > 0 && (
        <details className="group">
          <summary className="link cursor-pointer list-none text-sm font-semibold">Pokaż {reszta.length === 1 ? "jeszcze 1 ofertę" : `pozostałe ${ofert(reszta.length).replace("ofertę", "oferty")}`}</summary>
          <ul className="karta mt-2 divide-y divide-ramka">{reszta.map((o) => <Wiersz key={o.id} o={o} miejsce={miejsce} najtansza={false} slug={slug} />)}</ul>
        </details>
      )}
    </div>
  );
}

/** Sekcja na karcie modelu (kotwica #gdzie-kupic dla paska na telefonie i linków z list). */
export function SekcjaGdzieKupic({ oferty, nazwa, nieaktualna, slug }: { oferty: OfertaPubliczna[]; nazwa: string; nieaktualna?: boolean; slug?: string }) {
  const demo = oferty.some((o) => o.demo);
  return (
    <section id="gdzie-kupic" aria-labelledby="h-gdzie" className="scroll-mt-24 space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-xs font-semibold tracking-wide text-pomocniczy uppercase">Kupujesz samo urządzenie · linki partnerskie</p>
          <h2 id="h-gdzie" className="text-xl">Gdzie kupić {demo && <Demo />}</h2>
        </div>
        {oferty.length > 0 && <p className="text-sm text-pomocniczy">{ofert(oferty.length)} {wSklepach(new Set(oferty.map((o) => o.sklep)).size)}</p>}
      </div>
      {nieaktualna && <p role="status" className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">Ta oferta jest już nieaktualna. Poniżej aktualne ceny.</p>}
      {oferty.length ? (
        <>
          <TabelaOfert oferty={oferty} miejsce="karta" slug={slug} />
          <PodpisOfert oferty={oferty} />
        </>
      ) : (
        <p className="karta p-4 text-sm text-pomocniczy">Nie mamy teraz aktualnych ofert sklepów dla {nazwa}. Pokazujemy tylko ceny potwierdzone przez sklepy w ostatnim czasie.</p>
      )}
    </section>
  );
}

/** „od X zł w N sklepach” – link do tabeli na karcie modelu (nie prosto do sklepu). */
export function OdCenySklepow({ p, slug, className = "" }: { p: PodsumowanieOfert | null | undefined; slug: string; className?: string }) {
  if (!p) return null;
  return (
    <Link href={`/produkty/${slug}#gdzie-kupic`} className={`link inline-flex flex-wrap items-center gap-1 text-sm ${className}`}>
      <span>od <strong>{kwota(p.od)}</strong> {wSklepach(p.liczba)}</span>
      {p.demo && <Demo />}
    </Link>
  );
}

/** Przyklejony pasek na telefonie: „od X zł · porównaj N oferty”. Na komputerze ukryty (tabela jest widoczna obok). */
export function PasekOfert({ p }: { p: PodsumowanieOfert | null }) {
  if (!p) return null;
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-ramka bg-white/95 px-4 py-3 shadow-[0_-4px_16px_rgba(0,0,0,0.08)] backdrop-blur print:hidden lg:hidden">
      <a href="#gdzie-kupic" className="flex items-center justify-between gap-3">
        <span className="text-sm">od <strong className="font-naglowek text-lg">{kwota(p.od)}</strong>{p.demo && <span className="ml-1"><Demo /></span>}</span>
        <span className="przycisk min-h-11 px-4 text-sm">{p.liczba > 1 ? `porównaj ${ofert(p.liczba).replace("ofertę", "oferty")}` : "zobacz ofertę"}</span>
      </a>
    </div>
  );
}

/** Wynik doboru: samo polecane urządzenie w sklepach (osobno od zestawu z montażem). */
export function OfertyWDoborze({ oferty, slug, nazwa }: { oferty: OfertaPubliczna[]; slug: string; nazwa: string }) {
  if (!oferty.length) return null;
  return (
    <section aria-labelledby="h-dobor-sklepy" className="karta space-y-3 p-5 md:p-6">
      <div>
        <p className="text-xs font-semibold tracking-wide text-pomocniczy uppercase">Kupujesz samo urządzenie?</p>
        <h2 id="h-dobor-sklepy" className="mt-1 text-lg">{nazwa} w sklepach {oferty.some((o) => o.demo) && <Demo />}</h2>
      </div>
      <TabelaOfert oferty={oferty} miejsce="dobor" slug={slug} />
      <PodpisOfert oferty={oferty} />
      <Link href={`/produkty/${slug}#gdzie-kupic`} className="link text-sm">Wszystkie oferty i parametry urządzenia</Link>
    </section>
  );
}
