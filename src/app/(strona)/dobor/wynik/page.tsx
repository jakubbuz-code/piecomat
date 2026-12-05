import type { Metadata } from "next";
import Link from "next/link";
import { dobierz } from "@/lib/dobor";
import { lokalizacjaZKodu } from "@/lib/demo/regiony";
import { kategoria as kat, kategorie } from "@/lib/demo/katalog";
import { przedzialyRokuBudowy } from "@/lib/konfiguracja";
import { daneZParametrow, etykietyDomu, klasaZParametru, kominZParametru, zParametrami } from "@/lib/parametry";
import { etykietaKlasy, zbudujZestaw } from "@/lib/zestawy";
import { rekomendowanyInstalator } from "@/lib/demo/operacje";
import { KartaZestawu } from "@/components/KartaZestawu";
import { Kontener, Uwaga } from "@/components/ui/Sekcja";
import { Demo, DoWeryfikacji, Odznaka, Partner } from "@/components/ui/Odznaka";
import { Ikona } from "@/components/ui/Ikona";

export const metadata: Metadata = { title: "Wynik doboru", robots: { index: false } };

type SP = Record<string, string | string[] | undefined>;

const ofertyDodatkowe = [
  { warunek: (k: string) => k.startsWith("pompa"), tytul: "Fotowoltaika do pompy ciepła", opis: "Własny prąd obniża koszt ogrzewania pompą." },
  { warunek: (k: string) => k === "kociol-pellet", tytul: "Pellet w abonamencie", opis: "Dostawy pelletu przed sezonem, bez szukania." },
  { warunek: (_k: string, ocieplenie?: string) => ocieplenie === "brak", tytul: "Termomodernizacja", opis: "Ocieplenie zmniejsza potrzebną moc i rachunki." },
];

export default async function Wynik({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const dane = daneZParametrow(sp);
  const wynik = dobierz(dane);
  const lok = lokalizacjaZKodu(dane.kodPocztowy);
  const kategorieA = kategorie.filter((k) => k.poziom === "A" && ["pompa-ciepla-powietrze-woda", "kociol-pellet", "kociol-zgazowujacy-drewno"].includes(k.slug));
  const wybrana = typeof sp.kat === "string" && kat(sp.kat) ? sp.kat : wynik.temperaturaZasilania === "W35" ? "pompa-ciepla-powietrze-woda" : "kociol-pellet";
  const klasa = klasaZParametru(sp);
  const komin = kominZParametru(sp);
  const woj = lok?.wojewodztwo ?? "";
  const powiat = lok?.powiat ?? "";
  const inst = lok ? rekomendowanyInstalator(woj, powiat, wybrana) : null;
  const zestaw = zbudujZestaw({ kategoria: wybrana, mocKw: wynik.mocKw, klasa, woj, powiat, komin, instalatorId: inst?.id, nazwaInstalatora: inst?.nazwa });
  const paliwoStale = !wybrana.startsWith("pompa");
  const rok = przedzialyRokuBudowy.find((p) => p.klucz === dane.rokBudowy)?.etykieta ?? "nie wiem";
  const linkZapytania = `/zapytanie?${zParametrami(sp, { kat: wybrana, wersja: klasa, ...(zestaw ? { produkt: zestaw.produkt.slug } : {}) })}`;

  return (
    <Kontener className="py-8 md:py-12">
      <div className="grid gap-6 lg:grid-cols-[1fr_420px]">
        <div className="space-y-6 lg:col-start-1 lg:row-start-1">
          <section className="karta p-6">
            <p className="text-sm font-semibold text-pomocniczy">Zapotrzebowanie na moc grzewczą</p>
            <p className="mt-1 font-naglowek text-5xl font-extrabold">{wynik.mocKw.toLocaleString("pl-PL")} <span className="text-2xl">kW</span></p>
            <p className="mt-2 text-sm text-pomocniczy">
              Metoda wskaźnikowa: {wynik.mocWskaznikowaKw} kW
              {wynik.mocZuzyciaKw != null && <> · z rocznego zużycia: {wynik.mocZuzyciaKw} kW</>}
              {" · "}temperatura zasilania: {wynik.temperaturaZasilania === "do_weryfikacji" ? "do weryfikacji" : wynik.temperaturaZasilania}
            </p>
            <div className="mt-3 flex flex-wrap gap-2"><Odznaka rodzaj="weryfikacja">współczynniki do kalibracji przez nadzór</Odznaka>{lok?.demo && <Demo />}</div>
            {wynik.doWeryfikacji && (
              <div className="mt-4"><Uwaga rodzaj="ostrzezenie">{wynik.powodyWeryfikacji.join(" ")}</Uwaga></div>
            )}
          </section>

          <section className="karta p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg">Twój dom</h2>
              <Link className="link text-sm" href={`/dobor?${zParametrami(sp, {})}`}>zmień</Link>
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
              <div><dt className="text-pomocniczy">Lokalizacja</dt><dd className="font-semibold">{lok ? `${lok.gmina}, pow. ${lok.powiat}` : "kod nierozpoznany"}</dd></div>
              <div><dt className="text-pomocniczy">Metraż</dt><dd className="font-semibold">{dane.metraz ? `${dane.metraz} m²` : "nie wiem"}</dd></div>
              <div><dt className="text-pomocniczy">Rok budowy</dt><dd className="font-semibold">{rok}</dd></div>
              <div><dt className="text-pomocniczy">Ocieplenie</dt><dd className="font-semibold">{etykietyDomu.ocieplenie[dane.ocieplenie]}</dd></div>
              <div><dt className="text-pomocniczy">Ogrzewanie</dt><dd className="font-semibold">{etykietyDomu.ogrzewanie[dane.ogrzewanie]}</dd></div>
              <div><dt className="text-pomocniczy">Osoby (C.W.U.)</dt><dd className="font-semibold">{dane.osoby ?? "nie wiem"}</dd></div>
            </dl>
            {wynik.zalozenia.length > 0 && (
              <details className="mt-4 text-sm">
                <summary className="cursor-pointer font-semibold text-zar">Co założyliśmy ({wynik.zalozenia.length})</summary>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-pomocniczy">{wynik.zalozenia.map((z) => <li key={z}>{z}</li>)}</ul>
              </details>
            )}
            {!lok?.strefa && <p className="mt-3 text-xs text-pomocniczy">Strefa klimatyczna: do weryfikacji (tabela z normy do uzupełnienia).</p>}
          </section>

        </div>
        <aside className="space-y-4 lg:sticky lg:top-24 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-start">
          <nav className="grid grid-cols-3 rounded-przycisk border border-popiol bg-white p-1" aria-label="Wersja zestawu">
            {(["budzet", "srednia", "premium"] as const).map((k) => (
              <Link key={k} href={`?${zParametrami(sp, { wersja: k })}`} className={`rounded-[9px] py-2.5 text-center text-sm font-semibold ${k === klasa ? "bg-granat text-biel" : "text-granat"}`}>{etykietaKlasy[k]}</Link>
            ))}
          </nav>
          {zestaw ? (
            <KartaZestawu z={zestaw} linkZapytania={linkZapytania} />
          ) : (
            <div className="karta p-6">
              <DoWeryfikacji />
              <p className="mt-3">Brak urządzenia w tej wersji z mocą od {wynik.mocKw} kW w naszej bazie. Instalator przygotuje zestaw po kontakcie.</p>
              <Link href={linkZapytania} className="przycisk mt-4 w-full">Zamów wycenę od instalatora</Link>
            </div>
          )}
          <div className="karta p-5">
            <p className="text-xs font-semibold tracking-wide text-pomocniczy uppercase">Rekomendowany instalator dla Twojego powiatu</p>
            {inst ? (
              <div className="mt-3 flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-biel text-plomien"><Ikona nazwa="narzedzia" /></span>
                <div><p className="font-semibold">{inst.nazwa} {inst.demo && <Demo />}</p><p className="text-sm text-pomocniczy">{inst.miasto} · sprawdzony przez Piecomat</p></div>
              </div>
            ) : (
              <p className="mt-2 text-sm text-pomocniczy">Dobierzemy instalatora ręcznie i oddzwonimy.</p>
            )}
          </div>
        </aside>
        <div className="space-y-6 lg:col-start-1 lg:row-start-2">
          <section>
            <h2 className="mb-3 text-lg">Rodzaj źródła ciepła</h2>
            <div className="flex flex-wrap gap-2">
              {kategorieA.map((k) => (
                <Link key={k.slug} href={`?${zParametrami(sp, { kat: k.slug })}`} className={`rounded-full border px-4 py-2 text-sm font-semibold ${k.slug === wybrana ? "border-granat bg-granat text-biel" : "border-popiol bg-white"}`}>{k.nazwa}</Link>
              ))}
            </div>
            <p className="mt-3 text-sm"><Link className="link" href={`/porownaj/zrodla-ciepla?${zParametrami(sp, {})}`}>Porównaj koszty tych technologii dla Twojego domu</Link></p>
          </section>

          {paliwoStale && (
            <form className="karta flex flex-wrap items-end gap-3 p-5" method="get">
              {Object.entries(sp).filter(([k, v]) => k !== "komin" && typeof v === "string").map(([k, v]) => <input key={k} type="hidden" name={k} value={v as string} />)}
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
    </Kontener>
  );
}
