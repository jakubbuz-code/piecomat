import Link from "next/link";
import type { DefinicjaAtrybutu, Poziom, Produkt } from "@/lib/typy";
import { DO_WERYFIKACJI, kw, kwota, data as dataPL } from "@/lib/format";
import { Demo, DoWeryfikacji, ListaZum, Odznaka } from "@/components/ui/Odznaka";
import type { StatusPrzepisow } from "@/lib/antysmog/reguly";
import type { PodsumowanieOfert } from "@/lib/gdzieKupic/oferty";
import { wSklepach } from "@/lib/gdzieKupic/oferty";
import { czynnik, glosnosc, miaraEfektywnosci } from "@/lib/porownanie/modele";
import { PrzyciskPorownania } from "./Schowek";

interface Props {
  kategoria: string;
  nazwaKategorii: string;
  poziom: Poziom;
  produkty: Produkt[];
  /** „z montażem od” policzone na serwerze dla regionu z ?kod= (null = wycena po kontakcie). */
  zMontazem: Record<string, number | null>;
  maLokalizacje: boolean;
  atrybuty: DefinicjaAtrybutu[];
  kod: string;
  mocZDoboru: number | null;
  /** Przepisy antysmogowe w regionie klienta (slug → status i powód); puste bez kodu pocztowego. */
  przepisy?: Record<string, { status: StatusPrzepisow; powod: string }>;
  /** „od X zł w N sklepach” (oferty partnerskie, aktualne); brak klucza = brak ofert. */
  oferty?: Record<string, PodsumowanieOfert | null>;
}

/**
 * Lista modeli kategorii (karty jak w porównywarkach telefonów). Kolejność ustala strona (jawne sortowanie),
 * nigdy reklama ani partner. Przycisk „Dodaj do porównania” zapisuje wybór w schowku (localStorage + adres).
 */
export function Porownywarka({ kategoria, nazwaKategorii, poziom, produkty, zMontazem, maLokalizacje, atrybuty, kod, mocZDoboru, przepisy = {}, oferty = {} }: Props) {
  const linkProduktu = (slug: string) => `/produkty/${slug}${kod ? `?kod=${encodeURIComponent(kod)}` : ""}`;
  const maAtr = (k: string) => atrybuty.some((a) => a.klucz === k);

  return (
    <div className="space-y-6">
      {poziom === "B" && (
        <div className="karta flex flex-wrap items-center justify-between gap-4 p-5">
          <div>
            <DoWeryfikacji />
            <p className="mt-2 font-semibold">Ta kategoria: ankieta i wycena po kontakcie.</p>
            <p className="text-sm text-pomocniczy">Pełny dobór i wycena z montażem są dla kategorii poziomu A. Tu przygotujemy ofertę po krótkiej ankiecie i kontakcie instalatora.</p>
          </div>
          <Link href={`/zapytanie?kat=${kategoria}`} className="przycisk">Wypełnij ankietę</Link>
        </div>
      )}

      {produkty.length === 0 ? (
        <div className="karta p-6">
          <p className="font-semibold">Brak urządzeń spełniających kryteria.</p>
          <p className="mt-1 text-sm text-pomocniczy">Zmień filtry albo wyczyść je. W tej kategorii baza jest jeszcze uzupełniana.</p>
        </div>
      ) : (
        <>
          <h2 className="sr-only">Lista urządzeń: {nazwaKategorii}</h2>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label={`Lista urządzeń: ${nazwaKategorii}`}>
            {produkty.map((p) => {
              const montaz = zMontazem[p.slug] ?? null;
              const of = oferty[p.slug] ?? null;
              const ef = miaraEfektywnosci(p);
              const gl = glosnosc(p);
              const cz = czynnik(p);
              const bezParametrow = p.mocKw == null && p.cenaBrutto == null;
              const niedozwolone = przepisy[p.slug]?.status === "niedozwolone";
              return (
                <li key={p.slug} className={`karta flex flex-col border-t-2 border-t-granat p-4 md:p-5 ${niedozwolone ? "opacity-80" : ""}`}>
                  <div className="flex flex-wrap gap-1.5">
                    {p.demo && <Demo />}
                    {p.status === "do_weryfikacji" && <DoWeryfikacji />}
                    {p.listaZum === "tak" && <ListaZum />}
                    {mocZDoboru != null && p.mocKw != null && p.mocKw < mocZDoboru && <Odznaka rodzaj="weryfikacja">moc poniżej zapotrzebowania</Odznaka>}
                    {niedozwolone && <Odznaka rodzaj="blad">niedozwolone w regionie</Odznaka>}
                  </div>
                  {niedozwolone && <p className="mt-2 text-xs text-red-800">Przepisy antysmogowe: {przepisy[p.slug].powod}. Nie polecamy.</p>}
                  {przepisy[p.slug]?.status === "do_weryfikacji" && <p className="mt-2 text-xs text-amber-900">Przepisy antysmogowe: {przepisy[p.slug].powod}.</p>}
                  <p className="mt-3 text-sm text-pomocniczy">{p.producent}</p>
                  <h3 className="text-lg leading-snug"><Link href={linkProduktu(p.slug)} className="hover:underline">{p.model}</Link></h3>

                  {/* Miejsce na <PasmoMocy> (komponent grafika) – pasmo modulacji mocy względem zapotrzebowania domu. */}
                  <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 border-t border-ramka pt-3 text-sm [&_dd]:font-mono [&_dd]:text-[0.84rem]">
                    <dt className="text-pomocniczy">Moc</dt>
                    <dd className={`font-semibold ${p.mocKw == null ? "font-normal text-pomocniczy italic" : ""}`}>{p.mocKw != null ? kw(p.mocKw) : DO_WERYFIKACJI}{p.zakresMocy && <span className="font-normal text-pomocniczy"> ({p.zakresMocy[0].toLocaleString("pl-PL")}–{p.zakresMocy[1].toLocaleString("pl-PL")})</span>}</dd>
                    {(maAtr("scop55") || maAtr("sprawnosc")) && <><dt className="text-pomocniczy">Efektywność</dt><dd className={ef ? "font-semibold" : "text-pomocniczy italic"}>{ef ? ef.etykieta : DO_WERYFIKACJI}</dd></>}
                    {maAtr("glosnosc") && <><dt className="text-pomocniczy">Głośność</dt><dd className={gl != null ? "font-semibold" : "text-pomocniczy italic"}>{gl != null ? `${gl.toLocaleString("pl-PL")} dB(A)` : DO_WERYFIKACJI}</dd></>}
                    {maAtr("czynnik") && <><dt className="text-pomocniczy">Czynnik</dt><dd className={cz ? "font-semibold" : "text-pomocniczy italic"}>{cz ?? DO_WERYFIKACJI}</dd></>}
                  </dl>

                  <div className="mt-4 border-t border-ramka pt-3">
                    {of ? (
                      <>
                        <p className="text-sm text-pomocniczy">W sklepach</p>
                        <p className="flex flex-wrap items-center gap-1.5 text-xl font-extrabold">od {kwota(of.od)} {of.demo && <Demo />}</p>
                        <Link href={`/produkty/${p.slug}#gdzie-kupic`} className="link text-sm">porównaj ceny {wSklepach(of.liczba)}</Link>
                        <p className="text-xs text-pomocniczy">ceny z {dataPL(of.aktualizacja)}</p>
                      </>
                    ) : (
                      <>
                        <p className="text-sm text-pomocniczy">Cena orientacyjna urządzenia</p>
                        <p className="flex flex-wrap items-center gap-1.5 text-xl font-extrabold">{p.cenaBrutto != null ? kwota(p.cenaBrutto) : <span className="text-base font-semibold text-pomocniczy">{DO_WERYFIKACJI}</span>} {p.cenaBrutto != null && p.demo && <Demo />}</p>
                        <p className="text-xs text-pomocniczy">brak aktualnych ofert sklepów</p>
                      </>
                    )}
                    {bezParametrow ? (
                      <p className="mt-1 text-sm text-pomocniczy">Parametry do weryfikacji, wycena po kontakcie.</p>
                    ) : maLokalizacje ? (
                      <p className="mt-1 text-sm">Z montażem od <strong>{montaz != null ? `${kwota(montaz)}*` : "– wycena po kontakcie"}</strong></p>
                    ) : null}
                  </div>
                  <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-4">
                    <PrzyciskPorownania p={{ slug: p.slug, nazwa: `${p.producent} ${p.model}`, kategoria: p.kategoria }} />
                    <Link href={linkProduktu(p.slug)} className="link min-h-11 content-center text-sm">Karta modelu</Link>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
      {maLokalizacje && <p className="text-xs text-pomocniczy">* Orientacyjna cena zestawu z montażem według cennika regionalnego, bez dotacji.</p>}
    </div>
  );
}
