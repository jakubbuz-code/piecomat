"use client";

import { useState } from "react";
import Link from "next/link";
import type { DefinicjaAtrybutu, Poziom, Produkt } from "@/lib/typy";
import { kluczeKominowe } from "@/lib/demo/katalog";
import { BRAK_DANYCH, kw, kwota, lata, wartosc } from "@/lib/format";
import { Demo, DoWeryfikacji, ListaZum, Odznaka } from "@/components/ui/Odznaka";
import { Ikona } from "@/components/ui/Ikona";
import { etykietaPoziomu, tnTekst } from "./pomocnicze";
import type { StatusPrzepisow } from "@/lib/antysmog/reguly";
import type { PodsumowanieOfert } from "@/lib/gdzieKupic/oferty";
import { OdCenySklepow } from "@/components/gdzieKupic/GdzieKupic";

const MAKS = 4;

interface Props {
  kategoria: string;
  nazwaKategorii: string;
  poziom: Poziom;
  produkty: Produkt[];
  /** „z montażem od” policzone na serwerze dla regionu z ?kod= (null = wycena po kontakcie). */
  zMontazem: Record<string, number | null>;
  maLokalizacje: boolean;
  atrybuty: DefinicjaAtrybutu[];
  poczatkowe: string[];
  kod: string;
  mocZDoboru: number | null;
  /** Przepisy antysmogowe w regionie klienta (slug → status i powód); puste bez kodu pocztowego. */
  przepisy?: Record<string, { status: StatusPrzepisow; powod: string }>;
  /** „od X zł w N sklepach” (oferty partnerskie, aktualne); brak klucza = brak ofert. */
  oferty?: Record<string, PodsumowanieOfert | null>;
}

interface Komorka { tekst: string; najlepsza?: boolean; brak?: boolean }
type Wiersz = { naglowek: string } | { etykieta: string; komorki: Komorka[]; rozne: boolean };

function wierszLiczbowy(etykieta: string, liczby: (number | null)[], format: (v: number | null) => string, kierunek?: "wiecej_lepiej" | "mniej_lepiej"): Wiersz {
  const znane = liczby.filter((x): x is number => x != null);
  const najlepsza = kierunek && znane.length >= 2 && Math.min(...znane) !== Math.max(...znane) ? (kierunek === "wiecej_lepiej" ? Math.max(...znane) : Math.min(...znane)) : null;
  const komorki = liczby.map((x) => ({ tekst: format(x), najlepsza: najlepsza != null && x === najlepsza, brak: x == null }));
  return { etykieta, komorki, rozne: new Set(komorki.map((k) => k.tekst)).size > 1 };
}

function wierszTekstowy(etykieta: string, teksty: string[], brak: (t: string) => boolean = (t) => t === BRAK_DANYCH || t === "do weryfikacji"): Wiersz {
  const komorki = teksty.map((tekst) => ({ tekst, brak: brak(tekst) }));
  return { etykieta, komorki, rozne: new Set(teksty).size > 1 };
}

function zbudujWiersze(wybrane: Produkt[], atrybuty: DefinicjaAtrybutu[], zMontazem: Record<string, number | null>, maLokalizacje: boolean, oferty: Record<string, PodsumowanieOfert | null>): Wiersz[] {
  const montaz = (p: Produkt) => zMontazem[p.slug] ?? null;
  const wiersze: Wiersz[] = [
    { naglowek: "Cena i gwarancja" },
    wierszLiczbowy("Cena urządzenia (brutto)", wybrane.map((p) => p.cenaBrutto), (v) => kwota(v), "mniej_lepiej"),
    wierszLiczbowy("W sklepach od", wybrane.map((p) => oferty[p.slug]?.od ?? null), (v) => (v != null ? kwota(v) : "brak aktualnych ofert"), "mniej_lepiej"),
    wierszLiczbowy("Z montażem od*", wybrane.map(montaz), (v) => (v != null ? kwota(v) : maLokalizacje ? "wycena po kontakcie" : "podaj kod pocztowy"), "mniej_lepiej"),
    wierszLiczbowy("Gwarancja", wybrane.map((p) => p.gwarancjaLata), (v) => (v == null ? BRAK_DANYCH : lata(v)), "wiecej_lepiej"),
    wierszLiczbowy("Ocena (kryteria: sprawność, gwarancja, serwis w Polsce, cena)", wybrane.map((p) => p.ocena), (v) => (v == null ? BRAK_DANYCH : `${v.toLocaleString("pl-PL")} / 5`), "wiecej_lepiej"),
    { naglowek: "Parametry ogólne" },
    wierszLiczbowy("Moc znamionowa", wybrane.map((p) => p.mocKw), (v) => kw(v)),
    wierszTekstowy("Zakres mocy", wybrane.map((p) => (p.zakresMocy ? `${p.zakresMocy[0]}–${p.zakresMocy[1]} kW` : BRAK_DANYCH))),
    wierszTekstowy("Lista ZUM", wybrane.map((p) => tnTekst(p.listaZum))),
    wierszTekstowy("Ekoprojekt", wybrane.map((p) => tnTekst(p.ekoprojekt))),
    wierszTekstowy("Wymaga zasilania 3-fazowego", wybrane.map((p) => tnTekst(p.wymaga3Faz))),
  ];
  if (atrybuty.length) {
    wiersze.push({ naglowek: "Atrybuty kategorii" });
    for (const a of atrybuty) {
      const wart = wybrane.map((p) => p.atrybuty[a.klucz] ?? null);
      const etykieta = a.jednostka ? `${a.etykieta} (${a.jednostka})` : a.etykieta;
      if (wart.every((v) => v == null || typeof v === "number")) {
        wiersze.push(wierszLiczbowy(etykieta, wart as (number | null)[], (v) => wartosc(v), a.kierunek));
      } else {
        wiersze.push(wierszTekstowy(etykieta, wart.map((v) => wartosc(v))));
      }
    }
  }
  wiersze.push({ naglowek: "Wymagania kominowe i kotłowni według producenta" });
  for (const k of kluczeKominowe) {
    const teksty = wybrane.map((p) => {
      const w = p.wymogiKominowe.find((x) => x.klucz === k.klucz);
      if (!w || (w.wartosc == null && w.poziom === "do_weryfikacji")) return "do weryfikacji";
      if (w.poziom === "nie_dotyczy") return "nie dotyczy";
      return `${w.wartosc ?? BRAK_DANYCH} (${etykietaPoziomu[w.poziom]})`;
    });
    wiersze.push(wierszTekstowy(k.etykieta, teksty, (t) => t === "do weryfikacji" || t.startsWith(BRAK_DANYCH)));
  }
  wiersze.push({ naglowek: "Dokumenty i weryfikacja" });
  wiersze.push(wierszTekstowy("Dokumenty producenta", wybrane.map((p) => (p.dokumenty.length ? p.dokumenty.map((d) => `${d.nazwa}${d.url ? "" : " – link po weryfikacji"}`).join("; ") : BRAK_DANYCH))));
  wiersze.push(wierszTekstowy("Status danych", wybrane.map((p) => (p.status === "zweryfikowane" ? "zweryfikowane" : "do weryfikacji"))));
  return wiersze;
}

export function Porownywarka({ kategoria, nazwaKategorii, poziom, produkty, zMontazem, maLokalizacje, atrybuty, poczatkowe, kod, mocZDoboru, przepisy = {}, oferty = {} }: Props) {
  const [wybor, setWybor] = useState<string[]>(poczatkowe);
  const [tylkoRoznice, setTylkoRoznice] = useState(false);

  function przelacz(slug: string) {
    const nast = wybor.includes(slug) ? wybor.filter((s) => s !== slug) : wybor.length >= MAKS ? wybor : [...wybor, slug];
    setWybor(nast);
    // Wybór trzymamy w URL (?porownaj=slug1,slug2), żeby porównanie dało się udostępnić.
    const q = new URLSearchParams(window.location.search);
    if (nast.length) q.set("porownaj", nast.join(","));
    else q.delete("porownaj");
    const s = q.toString();
    window.history.replaceState(null, "", s ? `?${s}` : window.location.pathname);
  }

  function wyczysc() {
    setWybor([]);
    const q = new URLSearchParams(window.location.search);
    q.delete("porownaj");
    const s = q.toString();
    window.history.replaceState(null, "", s ? `?${s}` : window.location.pathname);
  }

  const wybrane = wybor.map((s) => produkty.find((p) => p.slug === s)).filter((p): p is Produkt => !!p);
  const wiersze = wybrane.length >= 2 ? zbudujWiersze(wybrane, atrybuty, zMontazem, maLokalizacje, oferty) : [];
  const linkProduktu = (slug: string) => `/produkty/${slug}${kod ? `?kod=${encodeURIComponent(kod)}` : ""}`;

  return (
    <div className="space-y-10">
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

      {/* Slot „Partner”: pusty = niewidoczny. Wyróżnienie partnera nigdy nie zmienia kolejności listy (zasada 6). */}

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
            const zaznaczony = wybor.includes(p.slug);
            const blokada = !zaznaczony && wybor.length >= MAKS;
            const montaz = zMontazem[p.slug] ?? null;
            const bezParametrow = p.mocKw == null && p.cenaBrutto == null;
            return (
              <li key={p.slug} className={`karta flex flex-col p-5 ${zaznaczony ? "border-granat ring-2 ring-granat/20" : ""}`}>
                <div className="flex flex-wrap gap-1.5">
                  {p.demo && <Demo />}
                  {p.status === "do_weryfikacji" && <DoWeryfikacji />}
                  {p.listaZum === "tak" && <ListaZum />}
                  {mocZDoboru != null && p.mocKw != null && p.mocKw < mocZDoboru && <Odznaka rodzaj="weryfikacja">moc poniżej zapotrzebowania</Odznaka>}
                  {przepisy[p.slug]?.status === "niedozwolone" && <Odznaka rodzaj="blad">niedozwolone w regionie</Odznaka>}
                </div>
                {przepisy[p.slug]?.status === "niedozwolone" && <p className="mt-2 text-xs text-red-800">Przepisy antysmogowe: {przepisy[p.slug].powod}. Nie polecamy.</p>}
                {przepisy[p.slug]?.status === "do_weryfikacji" && <p className="mt-2 text-xs text-amber-900">Przepisy antysmogowe: {przepisy[p.slug].powod}.</p>}
                <p className="mt-3 text-sm text-pomocniczy">{p.producent}</p>
                <h3 className="text-lg leading-snug"><Link href={linkProduktu(p.slug)} className="hover:underline">{p.model}</Link></h3>
                <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
                  <dt className="text-pomocniczy">Moc</dt><dd className="font-semibold">{kw(p.mocKw)}</dd>
                  <dt className="text-pomocniczy">Gwarancja</dt><dd className="font-semibold">{p.gwarancjaLata != null ? lata(p.gwarancjaLata) : BRAK_DANYCH}</dd>
                  <dt className="text-pomocniczy">Ocena</dt><dd className="font-semibold">{p.ocena != null ? `${p.ocena.toLocaleString("pl-PL")} / 5` : BRAK_DANYCH}</dd>
                </dl>
                <div className="mt-4 border-t border-ramka pt-3">
                  <p className="text-sm text-pomocniczy">Urządzenie</p>
                  <p className="text-xl font-extrabold">{kwota(p.cenaBrutto)}</p>
                  <OdCenySklepow p={oferty[p.slug]} slug={p.slug} className="mt-1" />
                  {bezParametrow ? (
                    <p className="mt-1 text-sm text-pomocniczy">Parametry i cena do weryfikacji, wycena po kontakcie.</p>
                  ) : maLokalizacje ? (
                    <p className="mt-1 text-sm">Z montażem od <strong>{montaz != null ? `${kwota(montaz)}*` : "– wycena po kontakcie"}</strong></p>
                  ) : (
                    <p className="mt-1 text-sm text-pomocniczy">Z montażem od: podaj kod pocztowy w filtrach.</p>
                  )}
                </div>
                <div className="mt-auto flex items-center justify-between gap-3 pt-4">
                  <label className={`flex min-h-11 items-center gap-2 text-sm font-semibold ${blokada ? "opacity-50" : "cursor-pointer"}`}>
                    <input type="checkbox" className="h-5 w-5 accent-zar" checked={zaznaczony} disabled={blokada} onChange={() => przelacz(p.slug)} />
                    porównaj<span className="sr-only"> {p.producent} {p.model}</span>
                  </label>
                  <Link href={linkProduktu(p.slug)} className="link text-sm">Karta produktu</Link>
                </div>
              </li>
            );
          })}
        </ul>
        </>
      )}
      <p className="text-xs text-pomocniczy">* Orientacyjna cena zestawu z montażem według cennika regionalnego, bez dotacji. Kolejność listy nie zależy od reklam ani partnerów.</p>

      {wybrane.length > 0 && (
        <section id="porownanie" aria-labelledby="tytul-porownania" className="scroll-mt-24">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 id="tytul-porownania" className="text-2xl">Porównanie ({wybrane.length} z {MAKS})</h2>
            <div className="flex flex-wrap items-center gap-3 print:hidden">
              <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
                <input type="checkbox" className="h-5 w-5 accent-zar" checked={tylkoRoznice} onChange={(e) => setTylkoRoznice(e.target.checked)} />
                tylko różnice
              </label>
              {/* PDF generujemy w przeglądarce (drukowanie do PDF). PDF serwerowy i dołączanie do zapytania – faza B. */}
              <button type="button" className="przycisk-drugi" onClick={() => window.print()}>
                <Ikona nazwa="dokument" />Zapisz porównanie jako PDF
              </button>
              <button type="button" className="link text-sm" onClick={wyczysc}>wyczyść wybór</button>
            </div>
          </div>
          {wybrane.length < 2 ? (
            <p className="karta p-5 text-sm text-pomocniczy">Zaznacz co najmniej jedno urządzenie więcej (do {MAKS} z tej samej kategorii), aby zobaczyć tabelę porównania.</p>
          ) : (
            <div className="karta relative overflow-x-auto">
              <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                <caption className="sr-only">Porównanie urządzeń: {nazwaKategorii}</caption>
                <thead>
                  <tr className="border-b border-ramka align-top">
                    <th scope="col" className="w-48 p-3 text-pomocniczy">Urządzenie</th>
                    {wybrane.map((p) => (
                      <th key={p.slug} scope="col" className="p-3">
                        <p className="text-xs font-semibold text-pomocniczy">{p.producent}</p>
                        <Link href={linkProduktu(p.slug)} className="font-naglowek text-base font-extrabold hover:underline">{p.model}</Link>
                        <div className="mt-1 flex flex-wrap items-center gap-1">
                          {p.demo && <Demo />}
                          <button type="button" className="link text-xs print:hidden" onClick={() => przelacz(p.slug)}>usuń</button>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {wiersze.map((w, i) => {
                    if ("naglowek" in w) {
                      return <tr key={i} className="bg-popiol/50"><th colSpan={wybrane.length + 1} scope="colgroup" className="px-3 py-2 text-xs font-bold tracking-wide text-pomocniczy uppercase">{w.naglowek}</th></tr>;
                    }
                    if (tylkoRoznice && !w.rozne) return null;
                    return (
                      <tr key={i} className="border-b border-ramka align-top">
                        <th scope="row" className="p-3 font-semibold">{w.etykieta}</th>
                        {w.komorki.map((c, j) => (
                          <td key={j} className={`p-3 ${c.najlepsza ? "bg-dotacja/10 font-extrabold text-dotacja" : ""} ${c.brak ? "text-pomocniczy" : ""}`}>
                            {c.tekst}{c.najlepsza && <span className="sr-only"> (najlepsza wartość)</span>}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="mt-3 text-xs text-pomocniczy">Najlepsza wartość (zielone tło, pogrubienie) wyróżniana wg kierunku atrybutu: cena i z montażem – niższa, gwarancja, ocena, SCOP, sprawność – wyższa. Brak wartości oznacza „brak danych” – niczego nie zgadujemy.</p>
        </section>
      )}

      {wybor.length >= 2 && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-ramka bg-white/95 p-3 print:hidden">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-1">
            <p className="text-sm font-semibold">Wybrano {wybor.length} z {MAKS} do porównania</p>
            <a href="#porownanie" className="przycisk min-h-11">Przejdź do porównania</a>
          </div>
        </div>
      )}
    </div>
  );
}
