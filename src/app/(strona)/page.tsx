import Link from "next/link";
import { Ikona } from "@/components/ui/Ikona";
import { Kontener } from "@/components/ui/Sekcja";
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

const kafelki = [
  { href: "/porownaj/pompa-ciepla-powietrze-woda", ikona: "pompa", nazwa: "Pompa ciepła" },
  { href: "/porownaj/kociol-pellet", ikona: "plomien", nazwa: "Kocioł na pellet" },
  { href: "/porownaj/kociol-zgazowujacy-drewno", ikona: "drewno", nazwa: "Kocioł na drewno" },
  { href: "/porownaj/kociol-gazowy", ikona: "gaz", nazwa: "Kocioł gazowy" },
  { href: "/porownaj/klimatyzacja-split", ikona: "klima", nazwa: "Klimatyzacja z grzaniem" },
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

const naglowekSekcji = "text-[clamp(2rem,1.2rem+2.6vw,3rem)] leading-[1.05] tracking-[-0.03em]";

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
      {/* 1. Pierwszy ekran: przewodnik + karta domu (kierunek A2) */}
      <section className="bg-granat text-biel">
        <div className="mx-auto max-w-[1240px] px-4 pt-6 pb-10 md:pt-14 lg:pb-16">
          <div className="max-w-3xl">
            <h1 className="text-[clamp(2rem,1.2rem+3vw,3.4rem)] leading-[1.03] tracking-[-0.04em] text-biel">Dobierz ogrzewanie do swojego domu</h1>
            <p className="mt-2 max-w-xl text-biel/75 md:mt-3 md:text-lg">Sześć prostych pytań, bez podawania telefonu. Zobaczysz zakres mocy, pasujące urządzenia i co się opłaca po latach.</p>
          </div>
          <div className="mt-5 md:mt-8">
            <Przewodnik wsp={wsp} produkty={produkty} zgodaMarketing={zgodaMarketing} poczatkowe={poczatkowe} />
          </div>
          <ul className="mt-6 grid grid-cols-2 gap-x-6 gap-y-2 text-sm text-biel/75 md:flex md:flex-wrap">
            {zaufanie.map((z) => (
              <li key={z.t} className="flex items-center gap-2"><Ikona nazwa={z.ikona} className="h-4 w-4 text-biel/70" /> {z.t}</li>
            ))}
          </ul>
        </div>
      </section>

      {/* 2. Jak to działa – z obietnicą kontaktu */}
      <section className="border-b border-ramka bg-white py-12 md:py-20">
        <Kontener>
          <h2 className={`${naglowekSekcji} max-w-2xl`}>Od opisu domu do oględzin – na Twoich warunkach</h2>
          <ol className="mt-8 grid gap-8 md:mt-10 md:grid-cols-3">
            {kroki.map((k) => (
              <li key={k.n} className="relative border-t-4 border-granat pt-5">
                <span className="absolute -top-1 left-0 h-1 w-16 bg-granat" aria-hidden="true" />
                <span className="font-naglowek text-4xl leading-none font-extrabold tracking-[-0.05em] text-granat md:text-6xl">{k.n}</span>
                <p className="mt-3 font-naglowek text-xl font-extrabold tracking-[-0.02em] md:text-2xl">{k.t}</p>
                <p className="mt-2 leading-relaxed text-pomocniczy md:text-lg">{k.o}</p>
              </li>
            ))}
          </ol>
          <a href="#przewodnik" className="przycisk mt-8 w-full sm:w-auto">Zacznij od pytań <Ikona nazwa="strzalka" /></a>
        </Kontener>
      </section>

      {/* 3. Narzędzia: kalkulator, porównywarka, sprawdzenie oferty, asystent */}
      <section className="py-12 md:py-20">
        <Kontener>
          <div className="flex flex-col justify-between gap-3 md:flex-row md:items-end">
            <div>
              <h2 className={naglowekSekcji}>Wolisz sprawdzić sam?</h2>
              <p className="mt-2 max-w-2xl text-pomocniczy md:text-lg">Te same dane i założenia co w przewodniku – bez zostawiania kontaktu.</p>
            </div>
          </div>
          <div className="mt-7 grid grid-cols-2 gap-3 lg:grid-cols-4 md:gap-4">
            {narzedzia.map((n) => (
              <Link key={n.href} href={n.href} className="group flex flex-col gap-2 rounded-[22px] border border-ramka bg-white p-4 transition md:gap-3 md:p-5 hover:-translate-y-1 hover:border-granat hover:shadow-[0_18px_40px_-24px_rgba(23,32,51,0.45)] md:p-6">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-granat text-biel md:h-12 md:w-12 md:rounded-2xl"><Ikona nazwa={n.ikona} className="h-5 w-5 md:h-6 md:w-6" /></span>
                <span className="font-naglowek text-lg leading-tight font-extrabold md:text-xl">{n.nazwa}</span>
                <span className="hidden text-pomocniczy sm:block">{n.opis}</span>
                <span className="mt-auto hidden items-center gap-1.5 font-semibold text-granat sm:inline-flex">Otwórz <Ikona nazwa="strzalka" className="h-4 w-4 transition group-hover:translate-x-0.5" /></span>
              </Link>
            ))}
          </div>
          <div className="mt-8">
            <p className="text-sm font-semibold text-pomocniczy">Wiesz już, czego szukasz?</p>
            <ul className="mt-3 flex gap-2 overflow-x-auto pb-1 md:flex-wrap md:overflow-visible">
              {kafelki.map((k) => (
                <li key={k.href} className="shrink-0">
                  <Link href={k.href} className="inline-flex min-h-12 items-center gap-2 rounded-full border border-ramka bg-white px-4 font-semibold hover:border-granat">
                    <Ikona nazwa={k.ikona} className="h-5 w-5 text-granat" /> {k.nazwa}
                  </Link>
                </li>
              ))}
              <li className="shrink-0"><Link href="/porownaj" className="inline-flex min-h-12 items-center gap-1.5 rounded-full px-4 font-semibold text-granat underline-offset-4 hover:underline">Wszystkie porównania <Ikona nazwa="strzalka" className="h-4 w-4" /></Link></li>
            </ul>
          </div>
        </Kontener>
      </section>

      {/* 4. Co się opłaca po latach */}
      <section className="border-y border-ramka bg-white py-12 md:py-20" id="koszty">
        <Kontener>
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <h2 className={naglowekSekcji}>Co się opłaca po latach?</h2>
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
      <section className="py-12 md:py-20">
        <Kontener className="grid gap-10 lg:grid-cols-[1fr_1.2fr] lg:gap-12">
          <div className="rounded-[24px] bg-granat p-6 text-biel md:p-8">
            <Ikona nazwa="telefon" className="h-8 w-8 text-plomien" />
            <h2 className="mt-3 text-2xl text-biel md:text-3xl">Jeden instalator, nie pięć telefonów</h2>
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
            <Link href="/porownaj" className="link mt-4 inline-flex items-center gap-1.5">Porównaj modele <Ikona nazwa="strzalka" className="h-4 w-4" /></Link>
          </div>
        </Kontener>
      </section>

      {/* 6. Pas dotacji */}
      <section className="pb-12 md:pb-20">
        <Kontener>
          <div className="grid gap-6 rounded-karta border border-ramka border-l-[6px] border-l-dotacja bg-white p-6 text-granat md:grid-cols-[auto_1fr_auto] md:items-center md:gap-10 md:p-12">
            <span className="hidden h-16 w-16 items-center justify-center rounded-full border-[1.5px] border-dotacja/40 text-dotacja md:flex"><Ikona nazwa="dotacja" className="h-8 w-8" /></span>
            <div>
              <p className="font-naglowek text-[clamp(1.6rem,1.1rem+2vw,2.5rem)] leading-tight font-extrabold text-granat">Sprawdź, ile dotacji możesz dostać</p>
              <p className="mt-3 max-w-xl text-pomocniczy md:text-lg">Kalkulator według zasad programu Czyste Powietrze wpisanych do serwisu. Wynik to szacunek, decyzję podejmuje fundusz.</p>
            </div>
            <Link href="/dotacje" className="inline-flex min-h-14 items-center justify-center gap-2 rounded-przycisk border-[1.5px] border-dotacja bg-white px-7 text-lg font-semibold text-dotacja hover:bg-dotacja/5">Policz dotację <Ikona nazwa="strzalka" /></Link>
          </div>
        </Kontener>
      </section>

      {/* 7. Poradniki */}
      {listaPoradnikow.length > 0 && (
        <section className="border-t border-ramka bg-white py-12 md:py-20">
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

      {/* 8. FAQ – krótko, pełna lista na /faq */}
      <section className="border-t border-ramka py-12 md:py-20">
        <Kontener className="grid gap-8 lg:grid-cols-[1fr_1.6fr] lg:gap-12">
          <div>
            <h2 className={naglowekSekcji}>Częste pytania</h2>
            <Link href="/faq" className="link mt-4 inline-flex items-center gap-1.5">Wszystkie pytania i odpowiedzi <Ikona nazwa="strzalka" className="h-4 w-4" /></Link>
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

      {/* 9. Dla instalatorów */}
      <section className="bg-granat py-14 text-biel md:py-24">
        <Kontener className="grid gap-10 md:grid-cols-[1.3fr_1fr] md:items-center">
          <div>
            <h2 className={`${naglowekSekcji} text-biel`}>Jesteś instalatorem?</h2>
            <p className="mt-4 max-w-xl text-biel/80 md:text-lg">Otrzymuj zapytania od klientów, którzy wiedzą już, czego potrzebują. Każde zapytanie dostaje tylko jedna firma.</p>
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
      <section className="pt-12">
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
