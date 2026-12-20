import type { Metadata } from "next";
import Link from "next/link";
import { parametryPubliczne, zParametrami } from "@/lib/parametry";
import { etykietaDotacji } from "@/lib/dotacje/reguly";
import { etykietaKlasy } from "@/lib/zestawy";
import { kwota, kw, DO_WERYFIKACJI } from "@/lib/format";
import { etykietyNosnikow, nosnikiPorownania } from "@/lib/silnik/wspolczynniki";
import { porownanieZParametrow } from "@/lib/porownanie/serwer";
import { technologie, type Technologia } from "@/lib/porownanie/technologie";
import { Kontener, NaglowekStrony, Uwaga } from "@/components/ui/Sekcja";
import { Demo } from "@/components/ui/Odznaka";
import { Ikona } from "@/components/ui/Ikona";
import { WykresKosztu, type SeriaWykresu } from "@/components/porownaj/WykresKosztu";
import type { SP } from "@/components/porownaj/pomocnicze";

export const metadata: Metadata = {
  alternates: { canonical: "/porownaj/zrodla-ciepla" },
  title: "Porównanie źródeł ciepła dla Twojego domu",
  description: "Pompa ciepła, pellet, drewno czy gaz? Orientacyjny koszt z montażem, koszt roczny i wykres kosztu łącznego w czasie. Założenia widoczne i do zmiany.",
};

const liczba = new Intl.NumberFormat("pl-PL", { maximumFractionDigits: 3 });
/** Parametry tej strony (założenia klienta) – nie przenosimy ich do doboru, ale tak – do zapytania i PDF. */
const czyZalozenie = (k: string) => k.startsWith("cena_") || k === "lata";

export default async function ZrodlaCiepla({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const d = await porownanieZParametrow(sp);
  const { wynik, lok, ceny, horyzont, wiersze } = d;
  const cenyPanelu = d.wsp.porownanie.cenyEnergii;
  const horyzontDemo = d.zrodloHoryzontu === "demo";
  const opisHoryzontu = horyzont == null ? "Horyzont do weryfikacji" : `${horyzont} ${horyzont === 1 ? "roku" : "latach"}`;
  const publiczne = parametryPubliczne(sp);
  const spDom: SP = Object.fromEntries(Object.entries(publiczne).filter(([k]) => !czyZalozenie(k) && k !== "kat"));
  // Do PDF tylko poprawne ceny klienta (spoza zakresu z panelu są pomijane – PDF odrzuciłby je z kodem 400).
  const spZalozenia: SP = Object.fromEntries(Object.entries(publiczne).filter(([k]) => k !== "kat" && !(k.startsWith("cena_") && d.zKlienta[k.slice(5) as keyof typeof d.zKlienta] == null)));
  const bazaDomu = zParametrami(spDom, {});
  const maDane = Object.keys(sp).length > 0;
  const cenyDemo = d.wsp.zrodla["porownanie.ceny_energii"] === "demo";
  const brakCen = nosnikiPorownania.filter((n) => ceny[n] == null);

  const serie: SeriaWykresu[] = wiersze.filter((w) => w.kosztLaczny != null).map((w) => ({ klucz: w.t.klucz, nazwa: w.t.nazwa, kolor: w.t.kolor, kreska: w.t.kreska }));

  return (
    <>
      <NaglowekStrony
        nadtytul="Porównanie źródeł ciepła"
        tytul="Które źródło ciepła dla Twojego domu?"
        opis="Cztery technologie przy tym samym zapotrzebowaniu na moc: koszt z montażem, dotacja, koszt roczny i koszt łączny w czasie. To szacunek – założenia widzisz i możesz zmienić."
      />
      <Kontener className="space-y-8 pb-16">
        {!maDane && <Uwaga rodzaj="ostrzezenie">Nie podano danych domu, więc użyliśmy wartości uśrednionych. <Link href="/dobor" className="link">Dobierz ogrzewanie do swojego domu</Link>, aby dostać dokładniejszy szacunek.</Uwaga>}

        <section className="karta flex flex-wrap items-center justify-between gap-4 p-6">
          <div>
            <p className="text-sm font-semibold text-pomocniczy">Zapotrzebowanie na moc grzewczą</p>
            <p className="font-naglowek text-4xl font-extrabold">{wynik.mocKw == null ? DO_WERYFIKACJI : <>{wynik.mocKw.toLocaleString("pl-PL")} <span className="text-xl">kW</span></>}{wynik.demo && <> <Demo /></>}</p>
            <p className="mt-1 text-sm text-pomocniczy">{lok ? `${lok.gmina}, pow. ${lok.powiat}` : "Lokalizacja: podaj kod pocztowy w doborze"}{lok?.demo && <> <Demo /></>}</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href={`/dobor?${bazaDomu}`} className="przycisk-drugi">Zmień dane domu</Link>
            <a href={`/api/porownanie/pdf?${zParametrami(spZalozenia, {})}`} className="przycisk-drugi" download><Ikona nazwa="dokument" className="h-5 w-5" /> Zapisz jako PDF</a>
          </div>
          {wynik.doWeryfikacji && <div className="w-full"><Uwaga rodzaj="ostrzezenie">{wynik.powodyWeryfikacji.join(" ")}</Uwaga></div>}
        </section>

        {d.bledyCen.length > 0 && <Uwaga rodzaj="ostrzezenie">Pominęliśmy ceny spoza dopuszczalnego zakresu (liczymy z ceną domyślną): {d.bledyCen.join(" ")}</Uwaga>}
        <form method="get" className="karta grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4" aria-label="Założenia porównania">
          {Object.entries(spDom).filter(([, v]) => typeof v === "string").map(([k, v]) => <input key={k} type="hidden" name={k} value={v as string} />)}
          {nosnikiPorownania.map((n) => (
            <div key={n}>
              <label htmlFor={`cena_${n}`} className="etykieta">{etykietyNosnikow[n]} (zł/kWh)</label>
              {/* Wartość z panelu tylko jako podpowiedź: „podane przez klienta” = wyłącznie to, co klient wpisał. */}
              <input id={`cena_${n}`} name={`cena_${n}`} inputMode="decimal" className="pole" defaultValue={d.zKlienta[n] == null ? "" : String(d.zKlienta[n]).replace(".", ",")} placeholder={cenyPanelu[n] == null ? DO_WERYFIKACJI : String(cenyPanelu[n]).replace(".", ",")} />
            </div>
          ))}
          <div>
            <label htmlFor="lata" className="etykieta">Horyzont (lata, 1–30)</label>
            <input id="lata" name="lata" type="number" min={1} max={30} className="pole" defaultValue={d.horyzontKlienta ?? ""} placeholder={d.wsp.porownanie.horyzontLat == null ? DO_WERYFIKACJI : String(d.wsp.porownanie.horyzontLat)} />
            {horyzontDemo && <p className="mt-1 text-xs"><Demo /> horyzont pokazowy</p>}
          </div>
          <div className="flex items-end"><button type="submit" className="przycisk w-full">Przelicz</button></div>
          <p className="text-xs text-pomocniczy sm:col-span-2 lg:col-span-4">
            {cenyDemo && <><Demo /> </>}Ceny domyślne ustala nadzór Piecomatu{brakCen.length ? `; brak ceny (${brakCen.map((n) => etykietyNosnikow[n].toLowerCase()).join(", ")}) = koszt roczny „do weryfikacji”` : ""}. Wpisz własne ceny energii końcowej za kWh i kliknij „Przelicz”.
          </p>
        </form>

        <section aria-labelledby="t-podsumowanie">
          <h2 id="t-podsumowanie" className="mb-3 flex items-center gap-2 text-2xl">Koszty w skrócie {d.demo && <Demo />}</h2>
          <p className="mb-2 text-xs text-pomocniczy md:hidden">Przewiń tabelę w bok, aby zobaczyć wszystkie technologie →</p>
          <div className="karta relative overflow-x-auto overscroll-x-contain">
            <table className="w-full min-w-[36rem] md:min-w-[720px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-ramka align-top">
                  <th scope="col" className="sticky left-0 z-20 w-[6.5rem] bg-white p-2 text-xs text-pomocniczy md:w-44 md:p-3 md:text-sm">Technologia</th>
                  {wiersze.map(({ t }) => (
                    <th key={t.klucz} scope="col" className="p-2 md:p-3">
                      <span className="mb-1 block h-1.5 w-10 rounded-full" style={{ backgroundColor: t.kolor }} aria-hidden="true" />
                      <span className="font-naglowek text-sm font-extrabold md:text-base">{t.nazwa}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-ramka align-top">
                  <th scope="row" className="sticky left-0 z-10 w-[6.5rem] bg-white p-2 text-xs font-semibold shadow-[1px_0_0_var(--color-ramka)] md:w-44 md:p-3 md:text-sm">Zestaw do wyceny</th>
                  {wiersze.map(({ t, zestaw }) => (
                    <td key={t.klucz} className="p-2 md:p-3">
                      {zestaw ? <>{zestaw.produkt.producent} {zestaw.produkt.model}{zestaw.produkt.demo && <> <Demo /></>}<br /><span className="text-xs text-pomocniczy">wersja {etykietaKlasy[zestaw.klasa].toLowerCase()}, {kw(zestaw.produkt.mocKw)}</span></>
                        : <span className="text-pomocniczy">brak urządzenia o tej mocy w bazie</span>}
                    </td>
                  ))}
                </tr>
                <tr className="border-b border-ramka align-top">
                  <th scope="row" className="sticky left-0 z-10 w-[6.5rem] bg-white p-2 text-xs font-semibold shadow-[1px_0_0_var(--color-ramka)] md:w-44 md:p-3 md:text-sm">Przepisy antysmogowe w regionie</th>
                  {wiersze.map(({ t, przepisy }) => (
                    <td key={t.klucz} className="p-2 md:p-3">
                      {przepisy.status === "niedozwolone" ? <span className="font-semibold text-amber-900">niedozwolone – nie polecamy<span className="block text-xs font-normal">{przepisy.powod}</span></span>
                        : przepisy.status === "do_weryfikacji" ? <span className="text-amber-900">do weryfikacji<span className="block text-xs">{przepisy.powod}</span></span>
                        : przepisy.status === "dozwolone" ? <span>dozwolone</span>
                        : <span className="text-pomocniczy">{lok ? "brak reguły (do uzupełnienia)" : "podaj kod pocztowy"}</span>}
                    </td>
                  ))}
                </tr>
                <tr className="border-b border-ramka align-top">
                  <th scope="row" className="sticky left-0 z-10 w-[6.5rem] bg-white p-2 text-xs font-semibold shadow-[1px_0_0_var(--color-ramka)] md:w-44 md:p-3 md:text-sm">Koszt z montażem</th>
                  {wiersze.map(({ t, zakup }) => <td key={t.klucz} className="p-2 md:p-3 font-extrabold">{kwota(zakup)}</td>)}
                </tr>
                <tr className="border-b border-ramka align-top">
                  <th scope="row" className="sticky left-0 z-10 w-[6.5rem] bg-white p-2 text-xs font-semibold shadow-[1px_0_0_var(--color-ramka)] md:w-44 md:p-3 md:text-sm">Szacunek dotacji</th>
                  {wiersze.map(({ t, dotacja, szacunek }) => (
                    <td key={t.klucz} className="p-2 md:p-3">{dotacja != null ? <span className="font-semibold text-dotacja">{kwota(dotacja)}{szacunek.demo && <> <Demo /></>}</span> : <span className="text-pomocniczy" title={szacunek.powod}>{szacunek.status === "niekwalifikowane" ? szacunek.powod : etykietaDotacji(szacunek)}</span>}</td>
                  ))}
                </tr>
                <tr className="border-b border-ramka align-top">
                  <th scope="row" className="sticky left-0 z-10 w-[6.5rem] bg-white p-2 text-xs font-semibold shadow-[1px_0_0_var(--color-ramka)] md:w-44 md:p-3 md:text-sm">Po dotacji</th>
                  {wiersze.map(({ t, zakup, dotacja, szacunek }) => (
                    <td key={t.klucz} className="p-2 md:p-3">{zakup != null && dotacja != null ? kwota(zakup - dotacja) : szacunek.status === "niekwalifikowane" && zakup != null ? kwota(zakup) : <span className="text-pomocniczy">do wyliczenia</span>}</td>
                  ))}
                </tr>
                <tr className="border-b border-ramka align-top">
                  <th scope="row" className="sticky left-0 z-10 w-[6.5rem] bg-white p-2 text-xs font-semibold shadow-[1px_0_0_var(--color-ramka)] md:w-44 md:p-3 md:text-sm">Sprawność / SCOP w szacunku</th>
                  {wiersze.map(({ t, sprawnosc, zrodloSprawnosci }) => (
                    <td key={t.klucz} className="p-2 md:p-3">{sprawnosc == null ? <span className="text-pomocniczy">brak danych</span> : <>{t.klucz === "pompa" ? `SCOP ${liczba.format(sprawnosc)} (${d.temp})` : `${Math.round(sprawnosc * 100)}%`}<span className="block text-xs text-pomocniczy">{zrodloSprawnosci}</span></>}</td>
                  ))}
                </tr>
                <tr className="border-b border-ramka align-top">
                  <th scope="row" className="sticky left-0 z-10 w-[6.5rem] bg-white p-2 text-xs font-semibold shadow-[1px_0_0_var(--color-ramka)] md:w-44 md:p-3 md:text-sm">Roczny koszt ogrzewania</th>
                  {wiersze.map(({ t, rocznyKoszt }) => <td key={t.klucz} className="p-2 md:p-3 font-extrabold">{rocznyKoszt != null ? kwota(Math.round(rocznyKoszt)) : <span className="font-normal text-pomocniczy">{DO_WERYFIKACJI}</span>}</td>)}
                </tr>
                <tr className="border-b border-ramka align-top">
                  <th scope="row" className="sticky left-0 z-10 w-[6.5rem] bg-white p-2 text-xs font-semibold shadow-[1px_0_0_var(--color-ramka)] md:w-44 md:p-3 md:text-sm">{horyzont == null ? "Koszt łączny (Horyzont do weryfikacji)" : <>Koszt łączny po {opisHoryzontu}</>}{horyzontDemo && <> <Demo /></>}</th>
                  {wiersze.map(({ t, kosztLaczny }) => <td key={t.klucz} className="p-2 md:p-3">{kosztLaczny != null ? kwota(Math.round(kosztLaczny)) : <span className="text-pomocniczy">do wyliczenia</span>}</td>)}
                </tr>
                <tr className="border-b border-ramka align-top">
                  <th scope="row" className="sticky left-0 z-10 w-[6.5rem] bg-white p-2 text-xs font-semibold shadow-[1px_0_0_var(--color-ramka)] md:w-44 md:p-3 md:text-sm">Prosty okres zwrotu względem obecnego ogrzewania</th>
                  {wiersze.map(({ t, zwrotOpis }) => <td key={t.klucz} className="p-2 md:p-3 text-pomocniczy">{zwrotOpis}</td>)}
                </tr>
                <tr className="align-top">
                  <th scope="row" className="sticky left-0 z-10 w-[6.5rem] bg-white p-2 text-xs font-semibold shadow-[1px_0_0_var(--color-ramka)] md:w-44 md:p-3 md:text-sm">Dalej</th>
                  {wiersze.map(({ t, zestaw }) => (
                    <td key={t.klucz} className="space-y-1 p-2 md:p-3">
                      <Link className="link block" href={`/porownaj/${t.kategoria}?${wynik.mocKw != null ? `moc=${wynik.mocKw}` : ""}${lok ? `&kod=${encodeURIComponent(lok.kod)}` : ""}`}>Porównaj urządzenia</Link>
                      <Link className="link block" href={`/dobor/wynik?${zParametrami(spDom, { kat: t.kategoria })}`}>{zestaw ? "Zobacz zestaw z doboru" : "Zobacz wynik doboru"}</Link>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
          {wiersze.some((w) => w.zakup == null) && <p className="mt-2 text-xs text-pomocniczy">Gdzie brakuje ceny zakupu (np. brak cennika montażu dla Twojego regionu lub urządzenia o tej mocy), pokazujemy „wycena po kontakcie”, a technologia nie trafia na wykres.</p>}
        </section>

        <section aria-labelledby="t-wykres">
          <h2 id="t-wykres" className="mb-3 flex items-center gap-2 text-2xl">Koszt łączny w czasie {d.demo && <Demo />}</h2>
          <div className="karta p-4 md:p-6">
            {horyzont == null ? <p className="text-pomocniczy">Horyzont do weryfikacji – wykres kosztu łącznego pojawi się, gdy nadzór ustali horyzont albo wpiszesz własny powyżej.</p> : serie.length > 0 ? <WykresKosztu dane={d.wykres} serie={serie} /> : <p className="text-pomocniczy">Wykres pojawi się, gdy dla co najmniej jednej technologii znamy koszt z montażem i koszt roczny (cena energii, sprawność i moc). Teraz: {DO_WERYFIKACJI}.</p>}
            <p className="mt-3 text-xs text-pomocniczy">Koszt łączny = zakup z montażem + roczny koszt energii × liczba lat, przy stałych cenach energii. Bez dotacji, serwisu i inflacji cen.</p>
          </div>
        </section>

        <section aria-labelledby="t-praktyka">
          <h2 id="t-praktyka" className="mb-3 text-2xl">Cechy praktyczne</h2>
          <p className="mb-2 text-xs text-pomocniczy md:hidden">Przewiń tabelę w bok, aby zobaczyć wszystkie technologie →</p>
          <div className="karta relative overflow-x-auto overscroll-x-contain">
            <table className="w-full min-w-[36rem] md:min-w-[720px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-ramka align-top">
                  <th scope="col" className="sticky left-0 z-20 w-[6.5rem] bg-white p-2 text-xs text-pomocniczy md:w-44 md:p-3 md:text-sm">Cecha</th>
                  {technologie.map((t) => <th key={t.klucz} scope="col" className="p-2 font-naglowek text-sm font-extrabold md:p-3 md:text-base">{t.nazwa}</th>)}
                </tr>
              </thead>
              <tbody>
                {([
                  ["Obsługa i wygoda", (t: Technologia) => t.praktyka.obsluga],
                  ["Miejsce", (t: Technologia) => t.praktyka.miejsce],
                  ["Komin", (t: Technologia) => t.praktyka.komin],
                  ["Gaz", (t: Technologia) => t.praktyka.gaz],
                  ["Zasilanie 3-fazowe", (t: Technologia) => t.praktyka.fazy],
                  ["Grzejniki", (t: Technologia) => t.praktyka.grzejniki],
                  ["Przyszłość dotacji", (t: Technologia) => t.przyszloscDotacji],
                ] as const).map(([etykieta, f]) => (
                  <tr key={etykieta} className="border-b border-ramka align-top">
                    <th scope="row" className="sticky left-0 z-10 w-[6.5rem] bg-white p-2 text-xs font-semibold shadow-[1px_0_0_var(--color-ramka)] md:w-44 md:p-3 md:text-sm">{etykieta}</th>
                    {technologie.map((t) => <td key={t.klucz} className="p-2 md:p-3">{f(t)}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="karta p-5" aria-labelledby="t-zalozenia">
          <h2 id="t-zalozenia" className="flex items-center gap-2 text-lg">Założenia tego szacunku {d.demo && <Demo />}</h2>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-pomocniczy">
            <li>Roczna energia cieplna = moc C.O. {kw(wynik.mocCoKw)} × {d.godziny ?? DO_WERYFIKACJI} godzin równoważnych{d.wsp.zrodla["dobor.rownowazne_godziny"] === "demo" ? " (wartość pokazowa)" : ""}.</li>
            <li>Roczny koszt = energia cieplna × cena energii ÷ sprawność. Sprawność z karty urządzenia z zestawu (SCOP {d.temp === "W35" ? "przy 35°C" : "przy 55°C"} dla pompy, sprawność w % dla kotłów); gdy karta jej nie podaje – wartość domyślna z panelu nadzoru.</li>
            <li>Ceny energii (zł/kWh): {nosnikiPorownania.map((n) => `${etykietyNosnikow[n].toLowerCase()} ${ceny[n] == null ? DO_WERYFIKACJI : liczba.format(ceny[n]!)}${d.zrodloCen[n] === "klient" ? " (Twoja)" : ""}`).join(", ")}. {horyzont == null ? "Horyzont do weryfikacji." : <>Stałe w całym horyzoncie {horyzont} {horyzont === 1 ? "roku" : "lat"}{d.zrodloHoryzontu === "klient" ? " (Twój)" : ""}.</>}</li>
            <li>Koszt z montażem: najtańszy dostępny zestaw (kolejność wersji: budżet, średnia, premium) i cennik regionalny; bez cennika dla regionu: „wycena po kontakcie”.</li>
            <li>Bez ciepłej wody użytkowej, serwisu, przeglądów i podatków. Dotacja: według reguł programu z panelu nadzoru (bez dochodu – do weryfikacji); kotły gazowe nie są wspierane. Przepisy antysmogowe: według reguł dla województwa i gminy.</li>
            <li>Okres zwrotu = koszt z montażem ÷ roczna oszczędność względem obecnego ogrzewania ({d.obecnyRoczny != null ? `obecny koszt roczny ok. ${kwota(Math.round(d.obecnyRoczny))}` : "wymaga podania paliwa, rocznego zużycia i ceny tego paliwa"}).</li>
            {wynik.zalozenia.map((z) => <li key={z}>{z}</li>)}
          </ul>
          <p className="mt-4 text-sm font-semibold">To jest szacunek, nie oferta. Wiążącą wycenę przygotuje instalator po weryfikacji. Porównanie nie uwzględnia reklam ani płatnych wyróżnień.</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link href={`/zapytanie?${zParametrami(spZalozenia, { porownanie: "1" })}`} className="przycisk">Zamów wycenę z tym porównaniem</Link>
            <Link href="/porownaj" className="przycisk-drugi">Porównaj urządzenia w kategoriach</Link>
          </div>
          <p className="mt-2 text-xs text-pomocniczy">Porównanie (PDF) dołączymy do Twojego zapytania – instalator zobaczy te same założenia.</p>
        </section>
      </Kontener>
    </>
  );
}
