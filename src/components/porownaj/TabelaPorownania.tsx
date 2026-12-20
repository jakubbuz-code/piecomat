"use client";

import { useState } from "react";
import Link from "next/link";
import type { GrupaPorownania } from "@/lib/porownanie/modele";
import { MAKS_POROWNANIA, adresPorownania } from "@/lib/porownanie/modele";
import { Demo } from "@/components/ui/Odznaka";
import { zdarzenie } from "./zdarzenie";

export interface KolumnaPorownania {
  slug: string;
  producent: string;
  model: string;
  demo: boolean;
  kategoria: string;
  /** „od X zł” do nagłówka kolumny (sklepy) albo null. */
  odCeny: string | null;
}

/**
 * Tabela porównania obok siebie. Na telefonie przewijana poziomo, z przyklejoną kolumną nazw parametrów.
 * „Pokaż tylko różnice” ukrywa wiersze z identycznymi wartościami. Lepsza wartość: zielone tło + słowo „lepsze”
 * (nie tylko kolor) – wyłącznie w wierszach z jednoznacznym kierunkiem.
 */
export function TabelaPorownania({ grupy, kolumny, kod, linkDodaj }: { grupy: GrupaPorownania[]; kolumny: KolumnaPorownania[]; kod: string; linkDodaj: string | null }) {
  const [tylkoRoznice, setTylkoRoznice] = useState(false);
  const slugi = kolumny.map((k) => k.slug);
  const bez = (slug: string) => adresPorownania(slugi.filter((s) => s !== slug)) + (kod ? `&kod=${encodeURIComponent(kod)}` : "");
  const doKodu = kod ? `&kod=${encodeURIComponent(kod)}` : "";
  const ukryte = grupy.reduce((n, g) => n + g.wiersze.filter((w) => !w.rozne).length, 0);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold">
          <input type="checkbox" className="h-5 w-5 accent-zar" checked={tylkoRoznice} onChange={(e) => setTylkoRoznice(e.target.checked)} />
          Pokaż tylko różnice{tylkoRoznice && ukryte > 0 && <span className="font-normal text-pomocniczy">(ukryto {ukryte})</span>}
        </label>
        <button type="button" className="link text-sm" onClick={() => window.print()}>Zapisz jako PDF</button>
      </div>

      <div className="karta relative overflow-x-auto overscroll-x-contain" tabIndex={0} aria-label="Tabela porównania – przewiń w bok, aby zobaczyć wszystkie modele">
        <table className="w-full border-collapse text-left text-sm" style={{ minWidth: `${6.5 + kolumny.length * 7.75}rem` }}>
          <caption className="sr-only">Porównanie modeli obok siebie</caption>
          <thead>
            <tr className="border-b border-ramka align-top">
              <th scope="col" className="sticky left-0 z-20 w-[6.5rem] bg-white p-2 text-xs font-semibold text-pomocniczy md:w-56 md:p-3">
                {kolumny.length} z {MAKS_POROWNANIA} modeli
                {linkDodaj && <Link href={linkDodaj} className="link mt-2 block text-xs font-semibold print:hidden">+ dodaj model</Link>}
              </th>
              {kolumny.map((k) => (
                <th key={k.slug} scope="col" className="min-w-[7.75rem] p-2 align-top md:min-w-[10rem] md:p-3">
                  <p className="text-xs font-semibold text-pomocniczy">{k.producent}</p>
                  <Link href={`/produkty/${k.slug}${kod ? `?kod=${encodeURIComponent(kod)}` : ""}`} className="font-naglowek text-sm leading-tight font-extrabold hover:underline md:text-base">{k.model}</Link>
                  {k.demo && <span className="ml-1 align-middle"><Demo /></span>}
                  {k.odCeny && <p className="mt-1 text-sm font-semibold">od {k.odCeny}</p>}
                  <div className="mt-2 flex flex-col gap-1.5 print:hidden">
                    <Link href={`/produkty/${k.slug}#gdzie-kupic`} className="inline-flex min-h-10 items-center justify-center rounded-przycisk border border-granat/25 px-2 text-xs font-semibold hover:border-granat/50" onClick={() => zdarzenie("klik_gdzie_kupic", { slug: k.slug, miejsce: "porownanie" })}>
                      Gdzie kupić
                    </Link>
                    <Link href={`/zapytanie?produkt=${k.slug}${doKodu}`} className="inline-flex min-h-10 items-center justify-center rounded-przycisk bg-zar px-2 text-xs font-semibold text-white hover:bg-zar-ciemny" onClick={() => zdarzenie("klik_montaz", { slug: k.slug, miejsce: "porownanie" })}>
                      Montaż z instalatorem
                    </Link>
                    {kolumny.length > 1 && <Link href={bez(k.slug)} className="text-xs text-pomocniczy underline-offset-2 hover:underline">usuń z porównania</Link>}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          {grupy.map((g) => {
            const wiersze = tylkoRoznice ? g.wiersze.filter((w) => w.rozne) : g.wiersze;
            if (!wiersze.length) return null;
            return (
              <tbody key={g.klucz}>
                <tr className="bg-biel">
                  <th scope="colgroup" colSpan={kolumny.length + 1} className="p-0 font-mono text-xs font-medium tracking-[0.1em] text-akcent-tekst uppercase">
                    <span className="sticky left-0 inline-block px-3 py-2">{g.tytul}</span>
                  </th>
                </tr>
                {wiersze.map((w) => (
                  <tr key={w.klucz} className="border-b border-ramka align-top last:border-0">
                    <th scope="row" className="sticky left-0 z-10 w-[6.5rem] bg-white p-2 text-xs font-semibold md:p-3 shadow-[1px_0_0_var(--color-ramka)] md:w-56 md:text-sm">
                      {w.etykieta}
                      {w.podpowiedz && <span className="mt-0.5 hidden text-[11px] font-normal text-pomocniczy md:block">{w.podpowiedz}</span>}
                    </th>
                    {w.komorki.map((c, i) => (
                      <td key={i} className={`p-2 md:p-3 ${c.lepsza ? "bg-dotacja/10 font-bold text-dotacja" : ""} ${c.brak ? "text-pomocniczy italic" : ""}`}>
                        {c.tekst}
                        {c.lepsza && <span className="ml-1 rounded-full bg-dotacja/15 px-1.5 py-0.5 text-[10px] font-bold uppercase not-italic">lepsze</span>}
                      </td>
                    ))}
                  </tr>
                ))}
                {g.uwaga && (
                  <tr><td colSpan={kolumny.length + 1} className="p-0"><p className="sticky left-0 max-w-[90vw] px-3 pb-3 text-xs text-pomocniczy md:max-w-none">{g.uwaga}</p></td></tr>
                )}
              </tbody>
            );
          })}
        </table>
      </div>
      <p className="text-xs text-pomocniczy">
        „Lepsze” zaznaczamy tylko tam, gdzie kierunek jest jednoznaczny: niższa cena i głośność, wyższy SCOP, sprawność i dłuższa gwarancja (wg kierunku z karty atrybutu).
        Moc, czynnik chłodniczy czy klasa nie są „lepsze” ani „gorsze” – zależą od domu. „Do weryfikacji” = brak wartości w danych producenta; niczego nie zgadujemy.
      </p>
    </div>
  );
}
