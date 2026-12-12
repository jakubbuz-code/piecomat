import Link from "next/link";
import { Ikona } from "@/components/ui/Ikona";
import { Kontener } from "@/components/ui/Sekcja";
import { Partner } from "@/components/ui/Odznaka";
import { Demo } from "@/components/ui/Odznaka";
import { Przewodnik, type ProduktPrzewodnika } from "@/components/strona/Przewodnik";
import { KosztyWLatach, type TechnologiaKosztu } from "@/components/strona/KosztyWLatach";
import { wspolczynnikiDoboru } from "@/lib/silnik/serwer";
import { pobierzKatalog } from "@/lib/katalog/serwer";
import { podsumowaniaOfert } from "@/lib/gdzieKupic/serwer";
import { porownanieZParametrow } from "@/lib/porownanie/serwer";
import { poradniki } from "@/lib/tresci/poradniki";
import { kwota } from "@/lib/format";
import type { Metadata } from "next";
import { JsonLd } from "@/components/JsonLd";
import { organizacjaJsonLd } from "@/lib/seo";

/** Strona czyta dane z bazy (współczynniki, katalog, oferty) – renderowana na żądanie, nie przy budowie obrazu. */
export const dynamic = "force-dynamic";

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
  { ikona: "klodka", t: "Bezpłatnie i bez rejestracji" },
  { ikona: "dokument", t: "Dane z kart producentów" },
  { ikona: "porownaj", t: "Ceny z wielu sklepów" },
  { ikona: "uzytkownik", t: "Instalatorzy z Twojego powiatu" },
];

const faq = [
  { p: "Czy dobór jest płatny?", o: "Nie. Dobór, porównanie i szacunek dotacji są bezpłatne i nie wymagają zakładania konta." },
  { p: "Skąd bierzecie moc dla mojego domu?", o: "Ze wskaźników zapotrzebowania na ciepło dla roku budowy i stanu ocieplenia, pomnożonych przez metraż. To szacunek. Dokładną moc potwierdza instalator, a najlepiej audyt energetyczny." },
  { p: "Skąd są ceny urządzeń?", o: "Z ofert sklepów i z cenników. Pokazujemy najniższą znaną cenę i datę jej pobrania. Wiążącą cenę z montażem przygotowuje instalator po weryfikacji." },
  { p: "Czy dostanę dotację z Czystego Powietrza?", o: "Kalkulator dotacji pokazuje szacunek według zasad programu w wersji wpisanej do serwisu. O przyznaniu dotacji decyduje fundusz, nie Piecomat." },
  { p: "Co się dzieje z moimi danymi po wysłaniu zapytania?", o: "Zapytanie trafia do instalatora z Twojego powiatu, który odpowiada na nie z wyceną. Szczegóły znajdziesz w polityce prywatności." },
  { p: "Czy reklamy wpływają na ranking?", o: "Nie. Miejsca partnerów są oznaczone i nie zmieniają doboru, kolejności propozycji ani rankingu." },
];

const zysk = [
  "Zapytania z pełną konfiguracją, listą materiałów i wyceną",
  "Do Twojej strony, CRM-u albo na e-mail",
  "Ty ustalasz obszar działania i swój cennik prac",
];

const naglowekSekcji = "text-[clamp(2rem,1.2rem+2.6vw,3rem)] leading-[1.05] tracking-[-0.03em]";

export default async function StronaGlowna() {
  const [wsp, katalog, porownanie] = await Promise.all([wspolczynnikiDoboru(), pobierzKatalog(), porownanieZParametrow({})]);
  const oferty = await podsumowaniaOfert(katalog.produkty.map((p) => p.slug));
  const liczbaAtr = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const produkty: ProduktPrzewodnika[] = katalog.produkty.map((p) => ({
    slug: p.slug,
    nazwa: `${p.producent} ${p.model}`,
    kategoria: p.kategoria,
    kategoriaNazwa: katalog.kategoria(p.kategoria)?.nazwa ?? p.kategoria,
    mocKw: p.mocKw,
    zakresMocy: p.zakresMocy,
    cenaOd: oferty[p.slug]?.od ?? null,
    listaZum: p.listaZum,
    sprawnosc: liczbaAtr(p.atrybuty.scop55) ?? liczbaAtr(p.atrybuty.sprawnosc),
    demo: p.demo || Boolean(oferty[p.slug]?.demo),
  }));
  const technologieKosztu: TechnologiaKosztu[] = porownanie.wiersze.map((w) => ({ klucz: w.t.klucz, nazwa: w.t.nazwa, kolor: w.t.kolor, kreska: w.t.kreska, zakup: w.zakup, roczny: w.rocznyKoszt }));
  const zOcena = katalog.produkty.filter((p) => p.ocena != null).sort((a, b) => b.ocena! - a.ocena!);
  const rankingOcen = zOcena.length > 0;
  const ranking = (rankingOcen ? zOcena : katalog.produkty.filter((p) => (oferty[p.slug]?.liczba ?? 0) > 0).sort((a, b) => (oferty[b.slug]?.liczba ?? 0) - (oferty[a.slug]?.liczba ?? 0))).slice(0, 5);
  const listaPoradnikow = poradniki.slice(0, 3);

  return (
    <>
      <JsonLd dane={organizacjaJsonLd()} />
      {/* Pierwszy ekran: rozmowa z doradcą + karta domu */}
      <section className="bg-granat text-biel">
        <div className="mx-auto max-w-[1240px] px-4 pt-8 pb-12 md:pt-14 lg:pb-16">
          <div className="max-w-3xl">
            <h1 className="text-[clamp(2.1rem,1.2rem+3vw,3.4rem)] leading-[1.03] tracking-[-0.04em] text-biel">Dobierz ogrzewanie do swojego domu</h1>
            <p className="mt-3 max-w-xl text-biel/75 md:text-lg">Pięć prostych pytań. Zobaczysz moc, pasujące urządzenia z cenami ze sklepów i co się opłaca po latach.</p>
          </div>
          <div className="mt-6 md:mt-8">
            <Przewodnik wsp={wsp} produkty={produkty} />
          </div>
          <ul className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm text-biel/75">
            {zaufanie.map((z) => (
              <li key={z.t} className="flex items-center gap-2"><Ikona nazwa={z.ikona} className="h-4 w-4 text-biel/70" /> {z.t}</li>
            ))}
          </ul>
        </div>
      </section>

      {/* Wiesz już, czego szukasz? */}
      <section className="py-14 md:py-20">
        <Kontener>
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <h2 className={naglowekSekcji}>Wiesz już, czego szukasz?</h2>
            <Link href="/porownaj" className="link inline-flex items-center gap-1.5">Wszystkie porównania <Ikona nazwa="strzalka" className="h-4 w-4" /></Link>
          </div>
          <div className="mt-8 grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-3">
            {kafelki.map((k) => (
              <Link
                key={k.href}
                href={k.href}
                className={`group relative flex min-h-36 flex-col justify-between gap-4 rounded-[22px] border p-4 transition duration-200 hover:-translate-y-1 hover:shadow-[0_18px_40px_-24px_rgba(23,32,51,0.45)] md:min-h-44 md:p-6 ${
                  k.wyroznienie ? "border-granat bg-granat text-white hover:bg-granat/90" : "border-ramka bg-white hover:border-granat"
                }`}
              >
                <span className={`flex h-12 w-12 items-center justify-center rounded-2xl md:h-14 md:w-14 ${k.wyroznienie ? "bg-white/15 text-white" : "bg-biel text-granat"}`}>
                  <Ikona nazwa={k.ikona} className="h-6 w-6 md:h-7 md:w-7" />
                </span>
                <span>
                  <span className={`block font-naglowek text-lg leading-tight font-extrabold md:text-2xl ${k.wyroznienie ? "text-white" : ""}`}>{k.nazwa}</span>
                  <span className={`mt-1 block text-sm ${k.wyroznienie ? "text-white/85" : "text-pomocniczy"}`}>{k.opis}</span>
                </span>
              </Link>
            ))}
          </div>
          {/* Miejsce na logotypy producentów i sklepów – tylko po zgodzie właścicieli znaków */}
        </Kontener>
      </section>

      {/* Jak to działa */}
      <section className="border-y border-ramka bg-white py-14 md:py-20">
        <Kontener>
          <h2 className={`${naglowekSekcji} max-w-2xl`}>Od opisu domu do oferty instalatora</h2>
          <ol className="mt-10 grid gap-10 md:grid-cols-3 md:gap-8">
            {kroki.map((k) => (
              <li key={k.n} className="relative border-t-4 border-granat pt-6">
                <span className="absolute -top-1 left-0 h-1 w-16 bg-granat" aria-hidden="true" />
                <span className="font-naglowek text-5xl leading-none font-extrabold tracking-[-0.05em] text-granat md:text-6xl">{k.n}</span>
                <p className="mt-4 font-naglowek text-2xl font-extrabold tracking-[-0.02em]">{k.t}</p>
                <p className="mt-2 text-lg leading-relaxed text-pomocniczy">{k.o}</p>
              </li>
            ))}
          </ol>
        </Kontener>
      </section>

      {/* Co się opłaca po latach */}
      <section className="py-14 md:py-20" id="koszty">
        <Kontener>
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <h2 className={naglowekSekcji}>Co się opłaca po latach?</h2>
              <p className="mt-3 max-w-2xl text-lg text-pomocniczy">Tańszy kocioł na start nie zawsze jest tańszy po kilkunastu latach. Przesuń suwak i zobacz, jak zmienia się łączny koszt.</p>
            </div>
            <Link href="/porownaj/zrodla-ciepla" className="link inline-flex items-center gap-1.5">Pełne porównanie i założenia <Ikona nazwa="strzalka" className="h-4 w-4" /></Link>
          </div>
          <div className="mt-8">
            {porownanie.horyzont != null
              ? <KosztyWLatach technologie={technologieKosztu} horyzont={porownanie.horyzont} demo={porownanie.demo} />
              : <p className="karta p-6 text-pomocniczy">Horyzont porównania do weryfikacji. Koszty roczne zobaczysz w <Link href="/porownaj/zrodla-ciepla" className="link">porównaniu źródeł ciepła</Link>.</p>}
          </div>
        </Kontener>
      </section>

      {/* Pas dotacji */}
      <section className="pb-14 md:pb-20">
        <Kontener>
          <div className="grid gap-8 rounded-karta border border-ramka border-l-[6px] border-l-dotacja bg-white p-7 text-granat md:grid-cols-[auto_1fr_auto] md:items-center md:gap-10 md:p-12">
            <span className="flex h-16 w-16 items-center justify-center rounded-full border-[1.5px] border-dotacja/40 text-dotacja"><Ikona nazwa="dotacja" className="h-8 w-8" /></span>
            <div>
              <p className="font-naglowek text-[clamp(1.75rem,1.1rem+2vw,2.5rem)] leading-tight font-extrabold text-granat">Sprawdź, ile dotacji możesz dostać</p>
              <p className="mt-3 max-w-xl text-lg text-pomocniczy">Kalkulator według zasad programu Czyste Powietrze wpisanych do serwisu. Wynik to szacunek, decyzję podejmuje fundusz.</p>
            </div>
            <Link href="/dotacje" className="inline-flex min-h-14 items-center justify-center gap-2 rounded-przycisk border-[1.5px] border-dotacja bg-white px-7 text-lg font-semibold text-dotacja hover:bg-dotacja/5">Policz dotację <Ikona nazwa="strzalka" /></Link>
          </div>
        </Kontener>
      </section>

      {/* Ranking i instalatorzy */}
      <section className="border-y border-ramka bg-white py-14 md:py-20">
        <Kontener className="grid gap-10 lg:grid-cols-[1.3fr_1fr] lg:gap-12">
          <div>
            <h2 className={naglowekSekcji}>{rankingOcen ? "Ranking urządzeń" : "Najczęściej oferowane"}</h2>
            <p className="mt-2 text-pomocniczy">{rankingOcen ? "Według oceny z jawnych kryteriów." : "Modele z największą liczbą ofert w sklepach. Ranking ocen pojawi się po zatwierdzeniu kryteriów."}</p>
            {ranking.length > 0 ? (
              <ol className="mt-6 divide-y divide-ramka border-y border-ramka">
                {ranking.map((p, i) => {
                  const o = oferty[p.slug];
                  return (
                    <li key={p.slug}>
                      <Link href={`/produkty/${p.slug}`} className="flex items-center gap-4 py-4 hover:underline underline-offset-[3px]">
                        <span className="w-8 font-naglowek text-2xl font-extrabold text-pomocniczy liczba">{i + 1}</span>
                        <span className="mr-auto">
                          <span className="block font-semibold leading-tight">{p.producent} {p.model}{(p.demo || o?.demo) && <> <Demo /></>}</span>
                          <span className="text-sm text-pomocniczy">{katalog.kategoria(p.kategoria)?.nazwa ?? p.kategoria}{o ? ` · ${o.liczba} ${o.liczba === 1 ? "oferta" : "ofert"}` : ""}</span>
                        </span>
                        <span className="text-right font-naglowek font-extrabold whitespace-nowrap">{o?.od != null ? <><span className="text-sm font-medium text-pomocniczy">od </span>{kwota(o.od)}</> : <span className="text-sm font-medium text-pomocniczy">wycena po kontakcie</span>}</span>
                      </Link>
                    </li>
                  );
                })}
              </ol>
            ) : <p className="mt-6 text-pomocniczy">Brak danych do rankingu – do weryfikacji.</p>}
          </div>
          <div className="rounded-[24px] bg-biel p-6 md:p-8">
            <Ikona nazwa="narzedzia" className="h-8 w-8 text-granat" />
            <h2 className="mt-3 text-2xl md:text-3xl">Instalator z Twojego powiatu</h2>
            <p className="mt-2 text-pomocniczy">Podaj kod pocztowy. Po doborze zapytanie trafi do instalatora, który działa w Twojej okolicy.</p>
            <form action="/dobor" method="get" className="mt-5 flex flex-col gap-3 sm:flex-row">
              <label htmlFor="kod-instalator" className="sr-only">Kod pocztowy</label>
              <input id="kod-instalator" name="kod" className="pole" inputMode="numeric" placeholder="np. 32-020" pattern="\d{2}-\d{3}" autoComplete="postal-code" />
              <button type="submit" className="przycisk shrink-0 px-6">Szukaj</button>
            </form>
          </div>
        </Kontener>
      </section>

      {/* Poradniki */}
      {listaPoradnikow.length > 0 && (
        <section className="py-14 md:py-20">
          <Kontener>
            <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
              <h2 className={naglowekSekcji}>Poradniki</h2>
              <Link href="/poradniki" className="link inline-flex items-center gap-1.5">Wszystkie poradniki <Ikona nazwa="strzalka" className="h-4 w-4" /></Link>
            </div>
            <div className="mt-8 grid gap-4 md:grid-cols-3">
              {listaPoradnikow.map((p) => (
                <Link key={p.slug} href={`/poradniki/${p.slug}`} className="karta flex flex-col gap-2 p-6 transition hover:border-granat">
                  <Ikona nazwa="dokument" className="h-6 w-6 text-granat" />
                  <span className="font-naglowek text-xl leading-tight font-extrabold">{p.tytul}</span>
                  <span className="text-pomocniczy">{p.opis}</span>
                </Link>
              ))}
            </div>
          </Kontener>
        </section>
      )}

      {/* FAQ */}
      <section className="border-t border-ramka bg-white py-14 md:py-20">
        <Kontener className="grid gap-8 lg:grid-cols-[1fr_1.6fr] lg:gap-12">
          <div>
            <h2 className={naglowekSekcji}>Częste pytania</h2>
            <p className="mt-3 text-pomocniczy">Nie ma tu Twojego pytania? Zacznij dobór, a instalator odpowie przy wycenie.</p>
          </div>
          <div className="divide-y divide-ramka border-y border-ramka">
            {faq.map((f) => (
              <details key={f.p} className="group py-1">
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 font-semibold">
                  {f.p}
                  <span className="text-2xl leading-none text-granat transition group-open:rotate-45" aria-hidden="true">+</span>
                </summary>
                <p className="pb-4 leading-relaxed text-pomocniczy">{f.o}</p>
              </details>
            ))}
          </div>
        </Kontener>
      </section>

      {/* Dla instalatorów – sekcja kontrastowa */}
      <section className="bg-granat py-16 text-biel md:py-24">
        <Kontener className="grid gap-10 md:grid-cols-[1.3fr_1fr] md:items-center">
          <div>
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
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/30 text-biel"><Ikona nazwa="check" className="h-4 w-4" /></span>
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
