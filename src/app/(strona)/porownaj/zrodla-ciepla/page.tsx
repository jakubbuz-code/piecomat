import type { Metadata } from "next";
import Link from "next/link";
import { dobierz } from "@/lib/dobor";
import { konfiguracja } from "@/lib/konfiguracja";
import { lokalizacjaZKodu } from "@/lib/demo/regiony";
import { produktyKategorii } from "@/lib/demo/katalog";
import { daneZParametrow, kominZParametru, parametryPubliczne, zParametrami } from "@/lib/parametry";
import { regulaDotacjiNaDzien } from "@/lib/dotacje/serwer";
import { etykietaDotacji, szacunekDotacji } from "@/lib/dotacje/reguly";
import { regulyAntysmogowe } from "@/lib/antysmog/serwer";
import { dozwoloneWRegionie, niedozwolone } from "@/lib/antysmog/reguly";
import { zbudujZestaw, etykietaKlasy, type Zestaw } from "@/lib/zestawy";
import { stawkiDoWyceny } from "@/lib/cenniki/serwer";
import { schematyDoDoboru, wspolczynnikiDoboru } from "@/lib/silnik/serwer";
import { cenyPubliczne } from "@/lib/hurtownie/cenyPubliczne";

import { kwota, kw, DO_WERYFIKACJI } from "@/lib/format";
import type { Klasa, Produkt } from "@/lib/typy";
import { Kontener, NaglowekStrony, Uwaga } from "@/components/ui/Sekcja";
import { Demo, DoWeryfikacji } from "@/components/ui/Odznaka";
import { WykresKosztu, type SeriaWykresu } from "@/components/porownaj/WykresKosztu";
import { liczbaZParametru, type SP } from "@/components/porownaj/pomocnicze";

export const metadata: Metadata = {
  title: "Porównanie źródeł ciepła dla Twojego domu",
  description: "Pompa ciepła, pellet, drewno czy gaz? Orientacyjny koszt z montażem, koszt roczny i wykres kosztu łącznego w czasie. Szacunek na danych pokazowych.",
};

type Technologia = {
  klucz: "pompa" | "pellet" | "drewno" | "gaz";
  nazwa: string;
  kategoria: string;
  kolor: string;
  kreska?: string;
  cena: "prad" | "pellet" | "drewno" | "gaz";
  praktyka: { obsluga: string; miejsce: string; komin: string; gaz: string; fazy: string; grzejniki: string };
  przyszloscDotacji: string;
};

// Opisy jakościowe, bez danych liczbowych. Wartości z kart produktów pokazujemy osobno (z odznaką „demo”).
const technologie: Technologia[] = [
  {
    klucz: "pompa", nazwa: "Pompa ciepła powietrze-woda", kategoria: "pompa-ciepla-powietrze-woda", kolor: "#172033", cena: "prad",
    praktyka: { obsluga: "Praca automatyczna, bez dosypywania paliwa.", miejsce: "Jednostka zewnętrzna przy budynku, zasobnik i osprzęt w kotłowni.", komin: "Nie wymaga komina.", gaz: "Nie wymaga gazu.", fazy: "Zależnie od modelu, część wymaga 3 faz (sprawdź kartę produktu).", grzejniki: "Najlepiej z podłogówką lub grzejnikami niskotemperaturowymi; dla starych grzejników sprawdza się SCOP przy 55°C." },
    przyszloscDotacji: "Pompy ciepła zostają w programie także po 1.01.2027 (wg specyfikacji). Kwoty i progi: do uzupełnienia z dokumentów NFOŚiGW.",
  },
  {
    klucz: "pellet", nazwa: "Kocioł na pellet", kategoria: "kociol-pellet", kolor: "#F97316", cena: "pellet",
    praktyka: { obsluga: "Automatyczne podawanie paliwa, okresowe czyszczenie i odbiór popiołu.", miejsce: "Kotłownia i miejsce na skład pelletu.", komin: "Wymagany komin; wymagania (np. wkład) wg producenta, patrz karta produktu.", gaz: "Nie wymaga gazu.", fazy: "Zwykle zasilanie 1-fazowe (do weryfikacji w karcie produktu).", grzejniki: "Pracuje z grzejnikami wysokotemperaturowymi." },
    przyszloscDotacji: "Reguły dotacji dla kotłów na biomasę: do uzupełnienia z dokumentów NFOŚiGW (m.in. lista ZUM).",
  },
  {
    klucz: "drewno", nazwa: "Kocioł zgazowujący drewno", kategoria: "kociol-zgazowujacy-drewno", kolor: "#C2410C", kreska: "6 4", cena: "drewno",
    praktyka: { obsluga: "Ręczny załadunek drewna, kilka razy na dobę lub rzadziej z dużym buforem.", miejsce: "Kotłownia, bufor ciepła i skład drewna.", komin: "Wymagany komin; wymagania wg producenta, patrz karta produktu.", gaz: "Nie wymaga gazu.", fazy: "Zwykle zasilanie 1-fazowe (do weryfikacji w karcie produktu).", grzejniki: "Pracuje z grzejnikami wysokotemperaturowymi, zwykle z buforem." },
    przyszloscDotacji: "Reguły dotacji dla kotłów na biomasę: do uzupełnienia z dokumentów NFOŚiGW.",
  },
  {
    klucz: "gaz", nazwa: "Kocioł gazowy kondensacyjny", kategoria: "kociol-gazowy", kolor: "#475569", cena: "gaz",
    praktyka: { obsluga: "Praca automatyczna, bez obsługi paliwa.", miejsce: "Mała kotłownia lub wnęka; bez składu paliwa.", komin: "System powietrzno-spalinowy (nie klasyczny komin) wg producenta.", gaz: "Wymaga gazu sieciowego lub zbiornika.", fazy: "Zwykle zasilanie 1-fazowe (do weryfikacji w karcie produktu).", grzejniki: "Pracuje z grzejnikami; najlepsza sprawność przy niskiej temperaturze powrotu." },
    przyszloscDotacji: "Kotły gazowe nie są wspierane w programie Czyste Powietrze (wg specyfikacji). Od 1.01.2027 niewspierane jest też ogrzewanie elektryczne inne niż pompy ciepła.",
  },
];

const klasy: Klasa[] = ["budzet", "srednia", "premium"];
const kluczeCen = ["prad", "pellet", "drewno", "gaz"] as const;
const etykietyCen: Record<(typeof kluczeCen)[number], string> = { prad: "Prąd (zł/kWh)", pellet: "Pellet (zł/kWh)", drewno: "Drewno (zł/kWh)", gaz: "Gaz ziemny (zł/kWh)" };
const liczba = new Intl.NumberFormat("pl-PL", { maximumFractionDigits: 1 });

export default async function ZrodlaCiepla({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const dane = daneZParametrow(sp);
  const [wsp, schematy, cenyZBazy] = await Promise.all([wspolczynnikiDoboru(), schematyDoDoboru(), cenyPubliczne()]);
  const wynik = dobierz(dane, wsp);
  const lok = lokalizacjaZKodu(dane.kodPocztowy);
  const komin = kominZParametru(sp);
  const woj = lok?.wojewodztwo ?? "";
  const powiat = lok?.powiat ?? "";

  const ceny = Object.fromEntries(kluczeCen.map((c) => [c, liczbaZParametru(sp, `cena_${c}`) ?? konfiguracja.cenyEnergii.wartosc[c]])) as Record<(typeof kluczeCen)[number], number>;
  const horyzont = Math.min(30, Math.max(1, Math.round(liczbaZParametru(sp, "lata") ?? konfiguracja.horyzontLat.wartosc)));
  const godziny = wsp.rownowazneGodziny;
  const godzinyDemo = wsp.zrodla["dobor.rownowazne_godziny"] === "demo";
  // Energia na C.O. (bez C.W.U.) – moc C.O. × równoważne godziny; brak którejkolwiek wartości = do weryfikacji.
  const energiaCieplaKWh = godziny && wynik.mocCoKw != null ? wynik.mocCoKw * godziny : null;
  const temp = wynik.temperaturaZasilania === "W35" ? "W35" : "W55";

  // Parametry domu bez ustawień tej strony – do linków wychodzących.
  const spDom: SP = Object.fromEntries(Object.entries(parametryPubliczne(sp)).filter(([k]) => !k.startsWith("cena_") && k !== "lata" && k !== "kat"));
  const bazaDomu = zParametrami(spDom, {});

  const teraz = new Date();
  const [stawki, regulaDotacji, regulyRegionu] = await Promise.all([stawkiDoWyceny(lok ? woj : null), regulaDotacjiNaDzien(teraz), regulyAntysmogowe(lok ? woj : null)]);
  // Przepisy antysmogowe: w zestawie preferujemy urządzenia dozwolone w regionie.
  const dozwolony = (p: Produkt) => !niedozwolone(dozwoloneWRegionie({ kategoria: p.kategoria, ekoprojekt: p.ekoprojekt }, regulyRegionu, lok ? woj : null, lok?.gmina, teraz));
  const wiersze = technologie.map((t) => {
    let zestaw: Zestaw | null = null;
    for (const klasa of klasy) {
      if (wynik.mocKw == null) break;
      zestaw = zbudujZestaw({ kategoria: t.kategoria, mocKw: wynik.mocKw, klasa, woj, powiat, komin, stawki, regulaDotacji, data: teraz, dozwolony, schematy, ogrzewanie: dane.ogrzewanie, cwuZasobnikL: wynik.cwu.zasobnikL, ceny: cenyZBazy });
      if (zestaw) break;
    }
    const wzor = zestaw?.produkt ?? produktyKategorii(t.kategoria).find((p) => typeof p.atrybuty[t.klucz === "pompa" ? (temp === "W35" ? "scop35" : "scop55") : "sprawnosc"] === "number") ?? null;
    const kluczSprawnosci = t.klucz === "pompa" ? (temp === "W35" ? "scop35" : "scop55") : "sprawnosc";
    const surowa = wzor?.atrybuty[kluczSprawnosci];
    const sprawnosc = typeof surowa === "number" ? (t.klucz === "pompa" ? surowa : surowa / 100) : null;
    const rocznyKoszt = energiaCieplaKWh != null && sprawnosc ? (energiaCieplaKWh * ceny[t.cena]) / sprawnosc : null;
    const zakup = zestaw?.suma ?? null;
    const szacunek = zestaw?.szacunekDotacji ?? szacunekDotacji(regulaDotacji, { kategoria: t.kategoria, data: teraz, zMontazem: true });
    const dotacja = szacunek.kwota;
    const przepisy = dozwoloneWRegionie({ kategoria: t.kategoria, ekoprojekt: zestaw?.produkt.ekoprojekt }, regulyRegionu, lok ? woj : null, lok?.gmina, teraz);
    return { t, zestaw, wzor, sprawnosc, rocznyKoszt, zakup, dotacja, szacunek, przepisy };
  });

  // Obecne ogrzewanie: tylko gdy podano paliwo i zużycie oraz mamy cenę tego paliwa (olej nie ma ceny w konfiguracji).
  const paliwo = dane.paliwo;
  const cenaObecna = paliwo !== "nie_wiem" ? (konfiguracja.cenyEnergii.wartosc as Record<string, number>)[paliwo] : undefined;
  const kWhNaJednostke = paliwo !== "nie_wiem" ? wsp.paliwa[paliwo].kWhNaJednostke : null;
  const obecnyRoczny = paliwo !== "nie_wiem" && dane.zuzycie && cenaObecna != null && kWhNaJednostke != null
    ? dane.zuzycie * kWhNaJednostke * cenaObecna
    : null;

  const wykres = Array.from({ length: horyzont + 1 }, (_, rok) => {
    const wiersz: Record<string, number | null> = { rok };
    for (const w of wiersze) wiersz[w.t.klucz] = w.rocznyKoszt == null ? null : Math.round((w.zakup ?? 0) + w.rocznyKoszt * rok);
    return wiersz;
  });
  const serie: SeriaWykresu[] = wiersze.map((w) => ({
    klucz: w.t.klucz,
    nazwa: `${w.t.nazwa}${w.zakup == null ? " (bez ceny zakupu)" : ""}`,
    kolor: w.t.kolor,
    kreska: w.t.kreska,
  }));

  const okresZwrotu = (zakup: number | null, roczny: number | null): string => {
    if (obecnyRoczny == null) return "podaj zużycie obecnego paliwa";
    if (zakup == null || roczny == null) return "do wyliczenia";
    const oszczednosc = obecnyRoczny - roczny;
    if (oszczednosc <= 0) return "brak oszczędności względem obecnego paliwa";
    return `${liczba.format(zakup / oszczednosc)} lat`;
  };
  const maDane = Object.keys(sp).length > 0;

  return (
    <>
      <NaglowekStrony
        nadtytul="Porównanie źródeł ciepła"
        tytul="Które źródło ciepła dla Twojego domu?"
        opis="Cztery technologie przy tym samym zapotrzebowaniu na moc: koszt z montażem, dotacja, koszt roczny i koszt łączny w czasie. To szacunek na danych pokazowych."
      />
      <Kontener className="space-y-8 pb-16">
        {!maDane && <Uwaga rodzaj="ostrzezenie">Nie podano danych domu, więc użyliśmy wartości uśrednionych. <Link href="/dobor" className="link">Dobierz ogrzewanie do swojego domu</Link>, aby dostać dokładniejszy szacunek.</Uwaga>}

        <section className="karta flex flex-wrap items-center justify-between gap-4 p-6">
          <div>
            <p className="text-sm font-semibold text-pomocniczy">Zapotrzebowanie na moc grzewczą</p>
            <p className="font-naglowek text-4xl font-extrabold">{wynik.mocKw == null ? DO_WERYFIKACJI : <>{wynik.mocKw.toLocaleString("pl-PL")} <span className="text-xl">kW</span></>}{wynik.demo && <> <Demo /></>}</p>
            <p className="mt-1 text-sm text-pomocniczy">{lok ? `${lok.gmina}, pow. ${lok.powiat}` : "Lokalizacja: podaj kod pocztowy w doborze"}{lok?.demo && <> <Demo /></>}</p>
          </div>
          <Link href={`/dobor?${bazaDomu}`} className="przycisk-drugi">Zmień dane domu</Link>
          {wynik.doWeryfikacji && <div className="w-full"><Uwaga rodzaj="ostrzezenie">{wynik.powodyWeryfikacji.join(" ")}</Uwaga></div>}
        </section>

        <form method="get" className="karta grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-6" aria-label="Założenia porównania">
          {Object.entries(spDom).filter(([, v]) => typeof v === "string").map(([k, v]) => <input key={k} type="hidden" name={k} value={v as string} />)}
          {kluczeCen.map((c) => (
            <div key={c}>
              <label htmlFor={`cena_${c}`} className="etykieta">{etykietyCen[c]}</label>
              <input id={`cena_${c}`} name={`cena_${c}`} inputMode="decimal" className="pole" defaultValue={String(ceny[c]).replace(".", ",")} />
            </div>
          ))}
          <div>
            <label htmlFor="lata" className="etykieta">Horyzont (lata, 1–30)</label>
            <input id="lata" name="lata" type="number" min={1} max={30} className="pole" defaultValue={horyzont} />
          </div>
          <div className="flex items-end"><button type="submit" className="przycisk w-full">Przelicz</button></div>
          <p className="text-xs text-pomocniczy sm:col-span-2 lg:col-span-6"><Demo /> Domyślne ceny energii są pokazowe (edytowalne przez nadzór). Wpisz własne ceny za kWh energii końcowej, a porównanie przeliczy się po kliknięciu „Przelicz”.</p>
        </form>

        <section aria-labelledby="t-podsumowanie">
          <h2 id="t-podsumowanie" className="mb-3 flex items-center gap-2 text-2xl">Koszty w skrócie <Demo /></h2>
          <div className="karta relative overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-ramka align-top">
                  <th scope="col" className="w-44 p-3 text-pomocniczy">Technologia</th>
                  {wiersze.map(({ t }) => (
                    <th key={t.klucz} scope="col" className="p-3">
                      <span className="mb-1 block h-1.5 w-10 rounded-full" style={{ backgroundColor: t.kolor }} aria-hidden="true" />
                      <span className="font-naglowek text-base font-extrabold">{t.nazwa}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-ramka align-top">
                  <th scope="row" className="p-3 font-semibold">Zestaw do wyceny</th>
                  {wiersze.map(({ t, zestaw }) => (
                    <td key={t.klucz} className="p-3">
                      {zestaw ? <>{zestaw.produkt.producent} {zestaw.produkt.model}<br /><span className="text-xs text-pomocniczy">wersja {etykietaKlasy[zestaw.klasa].toLowerCase()}, {kw(zestaw.produkt.mocKw)}</span></>
                        : <span className="text-pomocniczy">brak urządzenia o tej mocy w bazie</span>}
                    </td>
                  ))}
                </tr>
                <tr className="border-b border-ramka align-top">
                  <th scope="row" className="p-3 font-semibold">Przepisy antysmogowe w regionie</th>
                  {wiersze.map(({ t, przepisy }) => (
                    <td key={t.klucz} className="p-3">
                      {przepisy.status === "niedozwolone" ? <span className="font-semibold text-amber-900">niedozwolone – nie polecamy<span className="block text-xs font-normal">{przepisy.powod}</span></span>
                        : przepisy.status === "do_weryfikacji" ? <span className="text-amber-900">do weryfikacji<span className="block text-xs">{przepisy.powod}</span></span>
                        : przepisy.status === "dozwolone" ? <span>dozwolone</span>
                        : <span className="text-pomocniczy">{lok ? "brak reguły (do uzupełnienia)" : "podaj kod pocztowy"}</span>}
                    </td>
                  ))}
                </tr>
                <tr className="border-b border-ramka align-top">
                  <th scope="row" className="p-3 font-semibold">Koszt z montażem</th>
                  {wiersze.map(({ t, zakup }) => <td key={t.klucz} className="p-3 font-extrabold">{kwota(zakup)}</td>)}
                </tr>
                <tr className="border-b border-ramka align-top">
                  <th scope="row" className="p-3 font-semibold">Szacunek dotacji</th>
                  {wiersze.map(({ t, dotacja, szacunek }) => (
                    <td key={t.klucz} className="p-3">{dotacja != null ? <span className="font-semibold text-dotacja">{kwota(dotacja)}{szacunek.demo && <> <Demo /></>}</span> : <span className="text-pomocniczy" title={szacunek.powod}>{szacunek.status === "niekwalifikowane" ? szacunek.powod : etykietaDotacji(szacunek)}</span>}</td>
                  ))}
                </tr>
                <tr className="border-b border-ramka align-top">
                  <th scope="row" className="p-3 font-semibold">Po dotacji</th>
                  {wiersze.map(({ t, zakup, dotacja, szacunek }) => (
                    <td key={t.klucz} className="p-3">{zakup != null && dotacja != null ? kwota(zakup - dotacja) : szacunek.status === "niekwalifikowane" && zakup != null ? kwota(zakup) : <span className="text-pomocniczy">do wyliczenia</span>}</td>
                  ))}
                </tr>
                <tr className="border-b border-ramka align-top">
                  <th scope="row" className="p-3 font-semibold">Sprawność / SCOP w szacunku</th>
                  {wiersze.map(({ t, sprawnosc }) => (
                    <td key={t.klucz} className="p-3">{sprawnosc == null ? <span className="text-pomocniczy">brak danych</span> : t.klucz === "pompa" ? `SCOP ${liczba.format(sprawnosc)} (${temp})` : `${Math.round(sprawnosc * 100)}%`}</td>
                  ))}
                </tr>
                <tr className="border-b border-ramka align-top">
                  <th scope="row" className="p-3 font-semibold">Roczny koszt ogrzewania</th>
                  {wiersze.map(({ t, rocznyKoszt }) => <td key={t.klucz} className="p-3 font-extrabold">{rocznyKoszt != null ? kwota(Math.round(rocznyKoszt)) : <span className="font-normal text-pomocniczy">do wyliczenia</span>}</td>)}
                </tr>
                <tr className="border-b border-ramka align-top">
                  <th scope="row" className="p-3 font-semibold">Koszt łączny po {horyzont} {horyzont === 1 ? "roku" : "latach"}</th>
                  {wiersze.map(({ t, zakup, rocznyKoszt }) => (
                    <td key={t.klucz} className="p-3">{rocznyKoszt != null ? <>{kwota(Math.round((zakup ?? 0) + rocznyKoszt * horyzont))}{zakup == null && <span className="block text-xs text-pomocniczy">bez ceny zakupu</span>}</> : <span className="text-pomocniczy">do wyliczenia</span>}</td>
                  ))}
                </tr>
                <tr className="border-b border-ramka align-top">
                  <th scope="row" className="p-3 font-semibold">Prosty okres zwrotu względem obecnego paliwa</th>
                  {wiersze.map(({ t, zakup, rocznyKoszt }) => <td key={t.klucz} className="p-3 text-pomocniczy">{okresZwrotu(zakup, rocznyKoszt)}</td>)}
                </tr>
                <tr className="align-top">
                  <th scope="row" className="p-3 font-semibold">Dalej</th>
                  {wiersze.map(({ t, zestaw }) => (
                    <td key={t.klucz} className="space-y-1 p-3">
                      <Link className="link block" href={`/porownaj/${t.kategoria}?${wynik.mocKw != null ? `moc=${wynik.mocKw}` : ""}${lok ? `&kod=${encodeURIComponent(lok.kod)}` : ""}`}>Porównaj urządzenia</Link>
                      <Link className="link block" href={`/dobor/wynik?${zParametrami(spDom, { kat: t.kategoria })}`}>{zestaw ? "Zobacz zestaw z doboru" : "Zobacz wynik doboru"}</Link>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
          {wiersze.some((w) => w.zakup == null) && <p className="mt-2 text-xs text-pomocniczy">Gdzie brakuje ceny zakupu (np. brak cennika montażu dla Twojego regionu lub urządzenia o tej mocy), pokazujemy „wycena po kontakcie”, a linia na wykresie startuje od 0.</p>}
        </section>

        <section aria-labelledby="t-wykres">
          <h2 id="t-wykres" className="mb-3 flex items-center gap-2 text-2xl">Koszt łączny w czasie <Demo /></h2>
          <div className="karta p-4 md:p-6">
            <WykresKosztu dane={wykres} serie={serie} />
            <p className="mt-3 text-xs text-pomocniczy">Koszt łączny = zakup z montażem + roczny koszt energii × liczba lat, przy stałych cenach energii. Bez dotacji, serwisu i inflacji cen. Linia bez ceny zakupu zaczyna się od 0 zł.</p>
          </div>
        </section>

        <section aria-labelledby="t-praktyka">
          <h2 id="t-praktyka" className="mb-3 text-2xl">Cechy praktyczne</h2>
          <div className="karta relative overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-ramka align-top">
                  <th scope="col" className="w-44 p-3 text-pomocniczy">Cecha</th>
                  {technologie.map((t) => <th key={t.klucz} scope="col" className="p-3 font-naglowek text-base font-extrabold">{t.nazwa}</th>)}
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
                    <th scope="row" className="p-3 font-semibold">{etykieta}</th>
                    {technologie.map((t) => <td key={t.klucz} className="p-3">{f(t)}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="karta p-5" aria-labelledby="t-zalozenia">
          <h2 id="t-zalozenia" className="flex items-center gap-2 text-lg">Założenia tego szacunku <Demo /></h2>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-pomocniczy">
            <li>Roczna energia cieplna = moc C.O. {kw(wynik.mocCoKw)} × {godziny ?? DO_WERYFIKACJI} godzin równoważnych{godzinyDemo ? " (wartość pokazowa)" : ""}.</li>
            <li>Roczny koszt = energia cieplna × cena energii ÷ sprawność. Sprawność z karty urządzenia z zestawu: SCOP dla pompy ({temp === "W35" ? "przy 35°C" : "przy 55°C"}), sprawność w % dla kotłów.</li>
            <li>Ceny energii (zł/kWh): prąd {ceny.prad.toLocaleString("pl-PL")}, pellet {ceny.pellet.toLocaleString("pl-PL")}, drewno {ceny.drewno.toLocaleString("pl-PL")}, gaz {ceny.gaz.toLocaleString("pl-PL")}. Stałe w całym horyzoncie {horyzont} {horyzont === 1 ? "roku" : "lat"}.</li>
            <li>Koszt z montażem: najtańszy dostępny zestaw (kolejność wersji: budżet, średnia, premium) i cennik regionalny; bez cennika dla regionu: „wycena po kontakcie”.</li>
            <li>Bez ciepłej wody użytkowej, serwisu, przeglądów i podatków. Dotacja: według reguł programu z panelu nadzoru (bez dochodu – do weryfikacji; szacunek z dochodem policzysz w wyniku doboru); kotły gazowe nie są wspierane. Przepisy antysmogowe: według reguł dla województwa i gminy.</li>
            <li>Okres zwrotu = koszt z montażem ÷ roczna oszczędność względem obecnego paliwa ({obecnyRoczny != null ? `obecny koszt roczny ok. ${kwota(Math.round(obecnyRoczny))}` : "wymaga podania paliwa i rocznego zużycia"}).</li>
            {wynik.zalozenia.map((z) => <li key={z}>{z}</li>)}
          </ul>
          <p className="mt-4 text-sm font-semibold">To jest szacunek, nie oferta. Wiążącą wycenę przygotuje instalator po weryfikacji.</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link href={`/zapytanie?${bazaDomu}`} className="przycisk">Zamów wycenę od instalatora</Link>
            <Link href="/porownaj" className="przycisk-drugi">Porównaj urządzenia w kategoriach</Link>
          </div>
        </section>
      </Kontener>
    </>
  );
}
