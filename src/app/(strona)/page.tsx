import Link from "next/link";
import { Ikona } from "@/components/ui/Ikona";
import { Kontener, GlowaSekcji } from "@/components/ui/Sekcja";
import { RysunekPompyMonoblok, RysunekTechnologii, type KluczRysunku } from "@/components/rysunki/Rysunki";
import { Partner } from "@/components/ui/Odznaka";
import { Demo } from "@/components/ui/Odznaka";
import { Przewodnik } from "@/components/strona/Przewodnik";
import { produktyPrzewodnika } from "@/components/strona/produktyPrzewodnika";
import { odpowiedziZParametrow } from "@/components/strona/przewodnikLogika";
import { aktualneTresci } from "@/lib/zgody/serwer";
import { KosztyWLatach, type TechnologiaKosztu } from "@/components/strona/KosztyWLatach";
import { wspolczynnikiDoboru } from "@/lib/silnik/serwer";
import { porownanieZParametrow } from "@/lib/porownanie/serwer";
import { poradniki } from "@/lib/tresci/poradniki";
import { kwota } from "@/lib/format";
import type { Metadata } from "next";
import { JsonLd } from "@/components/JsonLd";
import { organizacjaJsonLd, serwisJsonLd } from "@/lib/seo";

/** Strona czyta dane z bazy (współczynniki, katalog, oferty) – renderowana na żądanie, nie przy budowie obrazu. */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
  description: "Dobierz pompę ciepła, pellet, drewno lub gaz do swojego domu. Zobacz zestaw według schematu producenta, koszt z montażem i szacunek dotacji.",
};

const kafelki: { href: string; rysunek: KluczRysunku; kolor: string; nazwa: string; opis: string }[] = [
  { href: "/porownaj/pompa-ciepla-powietrze-woda", rysunek: "pompa", kolor: "bg-tech-pompa", nazwa: "Pompa ciepła powietrze–woda", opis: "Odbiera ciepło z powietrza na zewnątrz i oddaje je do instalacji grzewczej oraz wody użytkowej." },
  { href: "/porownaj/kociol-pellet", rysunek: "pellet", kolor: "bg-tech-pellet", nazwa: "Kocioł na pellet", opis: "Automatyczny kocioł z zasobnikiem paliwa. Wymaga kotłowni, komina i miejsca na zapas pelletu." },
  { href: "/porownaj/kociol-zgazowujacy-drewno", rysunek: "drewno", kolor: "bg-tech-drewno", nazwa: "Kocioł zgazowujący drewno", opis: "Spala drewno w dwóch etapach. Zwykle pracuje z buforem ciepła i wymaga ręcznego załadunku." },
  { href: "/porownaj/kociol-gazowy", rysunek: "gaz", kolor: "bg-tech-gaz", nazwa: "Kocioł gazowy kondensacyjny", opis: "Odzyskuje ciepło ze spalin. Potrzebne przyłącze gazu albo zbiornik i odprowadzenie spalin." },
  { href: "/porownaj/klimatyzacja-split", rysunek: "pompa", kolor: "bg-tech-klima", nazwa: "Klimatyzacja z grzaniem", opis: "Pompa ciepła powietrze–powietrze: grzeje i chłodzi pomieszczenia, nie podgrzewa wody w grzejnikach." },
];

/** Narzędzia dla tych, którzy wolą sprawdzić sami (strony /asystent i /sprawdz-oferte buduje zespół marki). */
const narzedzia = [
  { href: "/kalkulator", ikona: "kalkulator", nazwa: "Kalkulator mocy", opis: "Metraż, ocieplenie, domownicy i ciepła woda. Wynik z zakresem i wyjaśnieniem, jak liczymy." },
  { href: "/porownaj", ikona: "porownaj", nazwa: "Porównaj modele", opis: "Parametry z kart producentów i ceny ze sklepów obok siebie." },
  { href: "/sprawdz-oferte", ikona: "tarcza", nazwa: "Sprawdź ofertę instalatora", opis: "Masz już wycenę? Zobacz, czy moc i zestaw mają sens." },
  { href: "/asystent", ikona: "pytanie", nazwa: "Zapytaj asystenta", opis: "Pytania o ogrzewanie, dotacje i montaż – odpowiedzi ze źródłami." },
];

const kroki = [
  { n: "01", t: "Odpowiedz na 6 pytań", o: "Ogrzewanie dziś, metraż, rok budowy, ocieplenie, priorytet i kod pocztowy. Gdy czegoś nie wiesz, przyjmiemy wartość uśrednioną i to zaznaczymy." },
  { n: "02", t: "Zobacz moc, zestaw i koszt", o: "Zakres mocy, 3 propozycje urządzeń, cenę montażu dla powiatu i szacunek dotacji. Kartę domu możesz wysłać sobie e-mailem." },
  { n: "03", t: "Jeden instalator, w Twojej porze", o: "Jeśli chcesz oględzin – Twoje dane dostaje tylko jeden instalator z powiatu i odzywa się w porze, którą wybierzesz." },
];

const zaufanie = [
  { ikona: "klodka", t: "Bezpłatnie i bez rejestracji" },
  { ikona: "dokument", t: "Dane z kart producentów" },
  { ikona: "porownaj", t: "Ceny z wielu sklepów" },
  { ikona: "uzytkownik", t: "Jeden instalator z Twojego powiatu" },
];

/** Krótkie FAQ na stronie głównej – pełna lista na /faq (zespół marki). */
const faq = [
  { p: "Czy dobór jest płatny?", o: "Nie. Dobór, porównanie, karta domu i szacunek dotacji są bezpłatne i nie wymagają konta. Instalator płaci nam za umówione z Tobą spotkanie (potwierdzone przez Ciebie) – Ty nie płacisz nic." },
  { p: "Komu przekazujecie mój numer telefonu?", o: "Tylko jednemu instalatorowi z Twojego powiatu – i tylko wtedy, gdy sam umówisz oględziny. Jeśli instalator nie przyjmie zapytania na czas, przekazujemy je kolejnemu, nigdy kilku firmom naraz." },
  { p: "Skąd bierzecie moc dla mojego domu?", o: "Ze wskaźników zapotrzebowania na ciepło dla roku budowy i stanu ocieplenia, pomnożonych przez metraż. Dlatego pokazujemy zakres, a nie jedną liczbę. Dokładną moc potwierdza instalator." },
];

const obietnica = [
  "Twój numer dostaje tylko jeden instalator z Twojego powiatu.",
  "Instalator odzywa się w porze, którą wybierzesz.",
  "Jeśli nie przyjmie zapytania na czas – przydzielimy innego.",
  "Wolisz bez telefonu? Wyślij sobie kartę domu e-mailem.",
];

const zysk = [
  "Zapytania z pełną konfiguracją, listą materiałów i wyceną",
  "Do Twojej strony, CRM-u albo na e-mail",
  "Ty ustalasz obszar działania i swój cennik prac",
];

const naglowekSekcji = "text-[clamp(2.2rem,1.4rem+3vw,4.1rem)] leading-[1.02] tracking-[-0.03em]";

export default async function StronaGlowna({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const [wsp, { katalog, oferty, produkty }, porownanie, zgody] = await Promise.all([wspolczynnikiDoboru(), produktyPrzewodnika(), porownanieZParametrow({}), aktualneTresci(["marketing_email"])]);
  // Link powrotny z karty domu / wyniku: odpowiedzi w adresie → przewodnik od razu na końcu.
  const poczatkowe = odpowiedziZParametrow(sp);
  const zgodaMarketing = { wersja: zgody.marketing_email?.wersja ?? 1, tresc: zgody.marketing_email?.tresc ?? null };
  const technologieKosztu: TechnologiaKosztu[] = porownanie.wiersze.map((w) => ({ klucz: w.t.klucz, nazwa: w.t.nazwa, kolor: w.t.kolor, kreska: w.t.kreska, zakup: w.zakup, roczny: w.rocznyKoszt }));
  const zOcena = katalog.produkty.filter((p) => p.ocena != null).sort((a, b) => b.ocena! - a.ocena!);
  const rankingOcen = zOcena.length > 0;
  const ranking = (rankingOcen ? zOcena : katalog.produkty.filter((p) => (oferty[p.slug]?.liczba ?? 0) > 0).sort((a, b) => (oferty[b.slug]?.liczba ?? 0) - (oferty[a.slug]?.liczba ?? 0))).slice(0, 5);
  const listaPoradnikow = poradniki.slice(0, 3);

  return (
    <>
      <JsonLd dane={organizacjaJsonLd()} />
      <JsonLd dane={serwisJsonLd()} />
      {/* 1. Okładka: tytuł wydania, rysunek techniczny i przewodnik (kierunek „Magazyn ekspertów”) */}
      <section className="pt-10 pb-14 md:pt-16 md:pb-20">
        <div className="mx-auto max-w-[1240px] px-5 md:px-10">
          <div className="grid gap-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-16">
            <div className="min-w-0">
              <p className="nadtytul">Temat wydania — Ogrzewanie domu</p>
              <h1 className="tytul-magazyn mt-4 text-[clamp(2.4rem,1.4rem+5.4vw,6.6rem)] md:mt-6 leading-[0.94]">Ciepło na następne lata. <em>Bez zgadywania</em><span className="text-zar">.</span></h1>
              <p className="mt-5 max-w-[38rem] font-naglowek text-[1.05rem] md:mt-7 md:text-[clamp(1.15rem,1rem+0.6vw,1.4rem)] leading-[1.48] text-[#2a2f45]">Odpowiedz na 6 pytań o swój dom. Policzymy zakres mocy, pokażemy koszty w latach i pasujące modele – ze źródłem przy liczbach. A gdy będziesz gotów, umówimy oględziny u&nbsp;jednego instalatora.</p>
              <ul className="mt-7 hidden flex-wrap gap-x-7 gap-y-2 border-t border-ramka pt-4 font-mono md:flex text-xs font-medium tracking-[0.04em] text-pomocniczy">
                {zaufanie.map((z) => <li key={z.t}>{z.t}</li>)}
              </ul>
              <figure className="mt-10 hidden md:block">
                <RysunekPompyMonoblok className="block w-full max-w-[640px]" />
                <figcaption className="mt-3 grid gap-x-6 gap-y-1.5 border-t border-granat pt-3 text-[0.8125rem] leading-normal text-pomocniczy sm:grid-cols-2">
                  <span><b className="font-semibold text-granat">Rys. 1.</b> Jednostka zewnętrzna pompy ciepła powietrze–woda (monoblok). Rysunek poglądowy.</span>
                  <span className="font-mono text-xs">1 wentylator · 2 wymiennik lamelowy · 3 przyłącza hydrauliczne · 4 stopy. Wymiary A, B – wg karty producenta.</span>
                </figcaption>
              </figure>
            </div>
            <div className="min-w-0 lg:pt-2">
              <Przewodnik wsp={wsp} produkty={produkty} zgodaMarketing={zgodaMarketing} poczatkowe={poczatkowe} />
            </div>
          </div>
        </div>
      </section>

      {/* 2. 01 Dobór – technologie z rysunkami */}
      <section className="pb-16 md:pb-28" id="dobor">
        <div className="mx-auto max-w-[1240px] px-5 md:px-10">
          <GlowaSekcji nr="01" dzial="Dobór" rubryka="Technologie" />
          <div className="mt-8 mb-10 grid gap-6 md:mt-9 md:mb-12 lg:grid-cols-2 lg:items-end lg:gap-12">
            <h2 className={`tytul-magazyn ${naglowekSekcji}`}>Pięć technologii. <em>Jedna</em> pasuje do Twojego domu najlepiej.</h2>
            <p className="font-naglowek text-lg leading-[1.55] text-[#2a2f45] lg:border-l lg:border-ramka lg:pl-8">Nie zaczynamy od marki, tylko od budynku. Każda technologia ma warunki, w których ma sens – przewodnik sprawdzi je na podstawie odpowiedzi o domu.</p>
          </div>
          <div className="grid grid-cols-1 border-t border-l border-t-granat border-l-ramka sm:grid-cols-2 lg:grid-cols-5">
            {kafelki.map((k, i) => (
              <Link key={k.href} href={k.href} className="group flex flex-col border-r border-b border-ramka p-5 transition-colors hover:bg-arkusz md:p-6">
                <span className="flex items-center justify-between font-mono text-xs text-pomocniczy"><span>1.{i + 1}</span><span aria-hidden="true" className={`h-3 w-3 ${k.kolor}`} /></span>
                <RysunekTechnologii klucz={k.rysunek} className="mt-4 mb-3 block w-full max-w-[220px]" />
                <span className="font-naglowek text-[1.4rem] leading-[1.12] tracking-[-0.01em] group-hover:underline group-hover:decoration-1 group-hover:underline-offset-[6px]">{k.nazwa}</span>
                <span className="mt-2.5 mb-4 flex-1 text-sm text-pomocniczy">{k.opis}</span>
                <span className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold">Porównaj modele <Ikona nazwa="strzalka" className="h-4 w-4 transition group-hover:translate-x-0.5" /></span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* 3. 02 Metoda – trzy kroki i zasada jednego instalatora */}
      <section className="border-y border-ramka bg-[#f4efe3] py-16 md:py-28" id="metoda">
        <div className="mx-auto max-w-[1240px] px-5 md:px-10">
          <GlowaSekcji nr="02" dzial="Metoda" rubryka="Jak to działa" />
          <h2 className={`tytul-magazyn mt-8 mb-10 max-w-4xl md:mb-14 ${naglowekSekcji}`}>Trzy kroki od pytania <em>do oględzin.</em></h2>
          <ol className="grid border-t border-granat md:grid-cols-3">
            {kroki.map((k, i) => (
              <li key={k.n} className={`py-7 md:pr-8 ${i > 0 ? "border-t border-ramka md:border-t-0 md:border-l md:pl-8" : ""}`}>
                <span aria-hidden="true" className="block font-naglowek text-[clamp(4.5rem,3rem+4vw,7rem)] leading-[0.9] font-light tracking-[-0.04em] text-zar italic">{i + 1}</span>
                <h3 className="mt-4 mb-2.5 text-[1.6rem] leading-[1.15]">{k.t}</h3>
                <p className="text-pomocniczy">{k.o}</p>
              </li>
            ))}
          </ol>
          <figure className="mt-14 grid grid-cols-[auto_minmax(0,1fr)] gap-4 border-t border-granat pt-8 md:mt-20 md:gap-10 md:pt-12">
            <span aria-hidden="true" className="font-naglowek text-[clamp(5rem,3rem+8vw,11rem)] leading-[0.7] font-light text-zar italic">„</span>
            <div>
              <blockquote className="font-naglowek text-[clamp(1.9rem,1.2rem+3vw,3.6rem)] leading-[1.08] font-light tracking-[-0.02em] italic">Twoje dane dostaje tylko jeden instalator. Nie pięciu, którzy zadzwonią jutro rano.</blockquote>
              <figcaption className="mono-etykieta mt-5">— Zasada pierwsza, Redakcja Piecomat</figcaption>
            </div>
          </figure>
          <div className="mt-12 flex flex-col gap-3 sm:flex-row sm:items-center">
            <a href="#przewodnik" className="przycisk">Zacznij od 6 pytań <Ikona nazwa="strzalka" /></a>
            <span className="text-sm text-pomocniczy">Bez rejestracji. Telefon podajesz dopiero, gdy chcesz oględzin.</span>
          </div>
        </div>
      </section>

      {/* 4. Narzędzia – spis treści dla samodzielnych */}
      <section className="py-16 md:py-24">
        <div className="mx-auto max-w-[1240px] px-5 md:px-10">
          <GlowaSekcji nr="03" dzial="Narzędzia" rubryka="Sprawdź sam" />
          <h2 className={`tytul-magazyn mt-8 ${naglowekSekcji}`}>Wolisz sprawdzić <em>sam?</em></h2>
          <p className="mt-4 max-w-2xl text-pomocniczy md:text-lg">Te same dane i założenia co w przewodniku – bez zostawiania kontaktu.</p>
          <ol className="mt-9 border-t border-granat">
            {narzedzia.map((n, i) => (
              <li key={n.href} className="border-b border-ramka">
                <Link href={n.href} className="group grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-baseline gap-x-4 py-5 md:grid-cols-[4rem_minmax(0,1fr)_minmax(0,1.4fr)_auto] md:gap-x-8">
                  <span className="font-mono text-sm text-akcent-tekst">3.{i + 1}</span>
                  <span className="font-naglowek text-[1.45rem] leading-tight group-hover:underline group-hover:decoration-1 group-hover:underline-offset-[6px]">{n.nazwa}</span>
                  <span className="col-start-2 text-pomocniczy md:col-start-auto">{n.opis}</span>
                  <Ikona nazwa="strzalka" className="row-start-1 h-5 w-5 self-center transition group-hover:translate-x-1 md:row-start-auto" />
                </Link>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* 4. Co się opłaca po latach */}
      <section className="border-y border-ramka bg-arkusz py-16 md:py-24" id="koszty">
        <Kontener>
          <GlowaSekcji nr="04" dzial="Koszty" rubryka="Rachunek w latach" />
          <div className="mt-8 flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <h2 className={`tytul-magazyn ${naglowekSekcji}`}>Co się opłaca <em>po latach?</em></h2>
              <p className="mt-3 max-w-2xl text-pomocniczy md:text-lg">Tańszy kocioł na start nie zawsze jest tańszy po kilkunastu latach. Przesuń suwak i zobacz, jak zmienia się łączny koszt.</p>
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

      {/* 5. Obietnica kontaktu + ranking */}
      <section className="py-16 md:py-24">
        <Kontener>
          <GlowaSekcji nr="05" dzial="Kontakt i ranking" rubryka="Jeden instalator" />
        </Kontener>
        <Kontener className="mt-10 grid gap-10 lg:grid-cols-[1fr_1.2fr] lg:gap-14">
          <div className="bg-granat p-6 text-biel md:p-9">
            <Ikona nazwa="telefon" className="h-8 w-8 text-plomien" />
            <h2 className="tytul-magazyn mt-4 text-[clamp(2rem,1.4rem+2vw,2.8rem)] text-biel">Jeden instalator, <em>nie pięć telefonów</em></h2>
            <ul className="mt-5 space-y-3">
              {obietnica.map((t) => (
                <li key={t} className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-plomien text-granat"><Ikona nazwa="check" className="h-3.5 w-3.5" /></span>
                  <span>{t}</span>
                </li>
              ))}
            </ul>
            <p className="mt-5 text-sm text-biel/70">Instalator płaci nam za umówione spotkanie z Tobą. Ty nie płacisz nic, a płatne wyróżnienia nie wpływają na dobór ani kolejność propozycji.</p>
            <a href="#przewodnik" className="przycisk mt-6 w-full sm:w-auto">Umów oględziny po 6 pytaniach</a>
          </div>
          <div>
            <h2 className={`tytul-magazyn ${naglowekSekcji}`}>{rankingOcen ? <>Ranking <em>urządzeń</em></> : <>Najczęściej <em>oferowane</em></>}</h2>
            <p className="mt-2 text-pomocniczy">{rankingOcen ? "Według oceny z jawnych kryteriów." : "Modele z największą liczbą ofert w sklepach. Ranking ocen pojawi się po zatwierdzeniu kryteriów."}</p>
            {ranking.length > 0 ? (
              <ol className="mt-7 divide-y divide-ramka border-t border-t-granat border-b border-b-ramka">
                {ranking.map((p, i) => {
                  const o = oferty[p.slug];
                  return (
                    <li key={p.slug}>
                      <Link href={`/produkty/${p.slug}`} className="flex items-center gap-4 py-4 hover:underline underline-offset-[3px]">
                        <span className="w-10 font-naglowek text-4xl leading-none font-light text-zar italic liczba">{i + 1}</span>
                        <span className="mr-auto">
                          <span className="block font-semibold leading-tight">{p.producent} {p.model}{(p.demo || o?.demo) && <> <Demo /></>}</span>
                          <span className="text-sm text-pomocniczy">{katalog.kategoria(p.kategoria)?.nazwa ?? p.kategoria}{o ? ` · ${o.liczba} ${o.liczba === 1 ? "oferta" : "ofert"}` : ""}</span>
                        </span>
                        <span className="text-right font-mono text-sm font-medium whitespace-nowrap">{o?.od != null ? <><span className="text-sm font-medium text-pomocniczy">od </span>{kwota(o.od)}</> : <span className="text-sm font-medium text-pomocniczy">wycena po kontakcie</span>}</span>
                      </Link>
                    </li>
                  );
                })}
              </ol>
            ) : <p className="mt-6 text-pomocniczy">Brak danych do rankingu – do weryfikacji.</p>}
            <Link href="/porownaj" className="link mt-4 inline-flex items-center gap-1.5">Porównaj modele <Ikona nazwa="strzalka" className="h-4 w-4" /></Link>
          </div>
        </Kontener>
      </section>

      {/* 6. Pas dotacji */}
      <section className="pb-16 md:pb-24" id="dotacje">
        <Kontener>
          <GlowaSekcji nr="06" dzial="Dotacje" rubryka="Czyste Powietrze" />
          <div className="mt-10 grid gap-6 border border-ramka border-l-[6px] border-l-dotacja bg-arkusz p-6 text-granat md:grid-cols-[auto_1fr_auto] md:items-center md:gap-10 md:p-12">
            <span className="hidden h-16 w-16 items-center justify-center rounded-full border-[1.5px] border-dotacja/40 text-dotacja md:flex"><Ikona nazwa="dotacja" className="h-8 w-8" /></span>
            <div>
              <p className="tytul-magazyn text-[clamp(1.9rem,1.2rem+2.4vw,3.2rem)] text-granat">Sprawdź, ile dotacji <em>możesz dostać</em></p>
              <p className="mt-3 max-w-xl text-pomocniczy md:text-lg">Kalkulator według zasad programu Czyste Powietrze wpisanych do serwisu. Wynik to szacunek, decyzję podejmuje fundusz.</p>
            </div>
            <Link href="/dotacje" className="inline-flex min-h-14 items-center justify-center gap-2 rounded-przycisk border-[1.5px] border-dotacja bg-white px-7 text-lg font-semibold text-dotacja hover:bg-dotacja/5">Policz dotację <Ikona nazwa="strzalka" /></Link>
          </div>
        </Kontener>
      </section>

      {/* 7. Poradniki */}
      {listaPoradnikow.length > 0 && (
        <section className="border-t border-ramka bg-arkusz py-16 md:py-24" id="poradniki">
          <Kontener>
            <GlowaSekcji nr="07" dzial="Poradniki" rubryka="Do czytania" />
            <div className="mt-8 flex flex-col justify-between gap-4 md:flex-row md:items-end">
              <h2 className={`tytul-magazyn ${naglowekSekcji}`}>Poradniki <em>redakcji</em></h2>
              <Link href="/poradniki" className="link inline-flex items-center gap-1.5">Wszystkie poradniki <Ikona nazwa="strzalka" className="h-4 w-4" /></Link>
            </div>
            <div className="mt-9 grid border-t border-granat md:grid-cols-3">
              {listaPoradnikow.map((p, i) => (
                <Link key={p.slug} href={`/poradniki/${p.slug}`} className={`group flex flex-col gap-3 border-b border-ramka py-7 md:border-b-0 md:pr-8 ${i > 0 ? "md:border-l md:pl-8" : ""}`}>
                  <span className="font-mono text-xs text-akcent-tekst">7.{i + 1} · Poradnik</span>
                  <span className="font-naglowek text-[1.6rem] leading-[1.12] tracking-[-0.01em] group-hover:underline group-hover:decoration-1 group-hover:underline-offset-[6px]">{p.tytul}</span>
                  <span className="text-pomocniczy">{p.opis}</span>
                </Link>
              ))}
            </div>
          </Kontener>
        </section>
      )}

      {/* 8. FAQ – krótko, pełna lista na /faq */}
      <section className="border-t border-ramka py-16 md:py-24">
        <Kontener>
          <GlowaSekcji nr="08" dzial="Pytania" rubryka="FAQ" />
        </Kontener>
        <Kontener className="mt-8 grid gap-8 lg:grid-cols-[1fr_1.6fr] lg:gap-12">
          <div>
            <h2 className={`tytul-magazyn ${naglowekSekcji}`}>Częste <em>pytania</em></h2>
            <Link href="/faq" className="link mt-4 inline-flex items-center gap-1.5">Wszystkie pytania i odpowiedzi <Ikona nazwa="strzalka" className="h-4 w-4" /></Link>
          </div>
          <div className="divide-y divide-ramka border-t border-t-granat border-b border-b-ramka">
            {faq.map((f) => (
              <details key={f.p} className="group py-1">
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-4 font-naglowek text-xl">
                  {f.p}
                  <span className="text-2xl leading-none text-granat transition group-open:rotate-45" aria-hidden="true">+</span>
                </summary>
                <p className="pb-4 leading-relaxed text-pomocniczy">{f.o}</p>
              </details>
            ))}
          </div>
        </Kontener>
      </section>

      {/* 9. Dla instalatorów */}
      <section className="bg-granat py-16 text-biel md:py-24">
        <Kontener>
          <GlowaSekcji nr="09" dzial="Dla instalatorów" rubryka="Współpraca" jasna />
        </Kontener>
        <Kontener className="mt-10 grid gap-10 md:grid-cols-[1.3fr_1fr] md:items-center">
          <div>
            <h2 className={`tytul-magazyn ${naglowekSekcji} text-biel`}>Jesteś <em>instalatorem?</em></h2>
            <p className="mt-4 max-w-xl text-biel/80 md:text-lg">Otrzymuj zapytania od klientów, którzy wiedzą już, czego potrzebują. Każde zapytanie dostaje tylko jedna firma.</p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link href="/dla-instalatorow/rejestracja" className="przycisk px-7">Zarejestruj firmę</Link>
              <Link href="/dla-instalatorow" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-przycisk border border-white/30 px-7 font-semibold text-biel hover:border-white/60">Jak to działa</Link>
            </div>
          </div>
          <ul className="space-y-3">
            {zysk.map((t) => (
              <li key={t} className="flex items-start gap-3 border-t border-white/20 py-4 text-biel">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/30 text-biel"><Ikona nazwa="check" className="h-4 w-4" /></span>
                <span className="pt-1 font-medium">{t}</span>
              </li>
            ))}
          </ul>
        </Kontener>
      </section>

      {/* Miejsce partnera */}
      <section className="pt-12">
        <Kontener>
          <div className="flex min-h-28 items-center justify-between gap-4 border border-dashed border-ramka-pola/60 bg-arkusz px-6 py-5 text-pomocniczy">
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
