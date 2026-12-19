"use client";

import { useState } from "react";
import { WykresKosztu, type SeriaWykresu } from "@/components/porownaj/WykresKosztu";
import { kwota } from "@/lib/format";
import { Demo } from "@/components/ui/Odznaka";
import { Ikona } from "@/components/ui/Ikona";

export interface TechnologiaKosztu {
  klucz: string;
  nazwa: string;
  kolor: string;
  kreska?: string;
  /** Koszt z montażem (zestaw z katalogu i cennika); null = brak danych. */
  zakup: number | null;
  /** Koszt energii na rok; null = brak danych. */
  roczny: number | null;
}

/**
 * „Co się opłaca po latach” – łączny koszt (zakup + energia × lata) z suwakiem horyzontu.
 * Liczby pochodzą z porównania źródeł ciepła (założenia z panelu); technologie bez danych idą na listę „do weryfikacji”.
 */
export function KosztyWLatach({ technologie, horyzont, demo }: { technologie: TechnologiaKosztu[]; horyzont: number; demo: boolean }) {
  const [lata, setLata] = useState(horyzont);
  // Gdy żadna technologia nie ma kosztu zakupu z montażem, pokazujemy sam koszt energii (wyraźnie opisany), a zakup jako „do weryfikacji”.
  const zZakupem = technologie.filter((t) => t.zakup != null && t.roczny != null);
  const tylkoEnergia = zZakupem.length === 0;
  const pelne = tylkoEnergia ? technologie.filter((t) => t.roczny != null) : zZakupem;
  const brak = technologie.filter((t) => !pelne.includes(t));
  const naRok = (t: TechnologiaKosztu, rok: number) => Math.round((tylkoEnergia ? 0 : t.zakup!) + t.roczny! * rok);
  const laczny = (t: TechnologiaKosztu) => naRok(t, lata);
  const dane = Array.from({ length: lata + 1 }, (_, rok) => ({ rok, ...Object.fromEntries(pelne.map((t) => [t.klucz, naRok(t, rok)])) }));
  const serie: SeriaWykresu[] = pelne.map((t) => ({ klucz: t.klucz, nazwa: t.nazwa, kolor: t.kolor, kreska: t.kreska }));
  const ranking = [...pelne].sort((a, b) => laczny(a) - laczny(b));

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:gap-8">
      <div className="karta p-4 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label htmlFor="pcm-lata" className="font-semibold">Horyzont: <span className="font-naglowek text-2xl font-extrabold">{lata} lat</span></label>
          {demo && <Demo />}
        </div>
        <input id="pcm-lata" type="range" min={5} max={25} step={1} value={lata} onChange={(e) => setLata(Number(e.target.value))} className="mt-2 h-10 w-full accent-granat" />
        {pelne.length > 0 ? <WykresKosztu dane={dane} serie={serie} /> : <p className="py-10 text-center text-pomocniczy">Brak pełnych danych do wykresu – ceny i sprawności do weryfikacji.</p>}
      </div>
      <div>
        <p className="font-semibold">{tylkoEnergia ? `Koszt energii po ${lata} latach` : `Łącznie po ${lata} latach`}</p>
        <ol className="mt-3 space-y-2.5">
          {ranking.map((t, i) => (
            <li key={t.klucz} className={`flex items-center gap-3 rounded-2xl border-2 bg-white p-4 ${i === 0 ? "border-dotacja" : "border-ramka"}`}>
              <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: t.kolor }} aria-hidden="true" />
              <span className="mr-auto font-semibold leading-tight">{t.nazwa}{i === 0 && <span className="block text-sm font-medium text-dotacja">{tylkoEnergia ? "najniższy koszt energii" : "najtaniej w tym horyzoncie"}</span>}</span>
              <span className="font-naglowek text-lg font-extrabold whitespace-nowrap">{kwota(laczny(t))}</span>
            </li>
          ))}
          {brak.map((t) => (
            <li key={t.klucz} className="flex items-center gap-3 rounded-2xl border-2 border-dashed border-ramka bg-white p-4 text-pomocniczy">
              <span className="mr-auto font-semibold leading-tight">{t.nazwa}</span>
              <span className="text-sm">do weryfikacji</span>
            </li>
          ))}
        </ol>
        {tylkoEnergia && <p className="mt-3 flex gap-2 rounded-xl border border-ramka bg-biel px-3 py-2.5 text-sm text-pomocniczy"><Ikona nazwa="info" className="mt-0.5 h-4 w-4 shrink-0 text-granat" /><span>Koszt zakupu z montażem do weryfikacji, więc wykres pokazuje tylko energię. Pełny koszt zobaczysz w wycenie zestawu.</span></p>}
        <p className="mt-3 text-sm text-pomocniczy">{tylkoEnergia ? "Energia na rok razy liczba lat" : "Zakup z montażem plus energia na rok razy liczba lat"}, dla domu o uśrednionych parametrach. Bez serwisu, inflacji i zmian cen energii. Dla Twojego domu policzysz to po doborze.</p>
      </div>
    </div>
  );
}
