"use client";

import Link from "next/link";
import { useActionState } from "react";
import { FormularzBezResetu } from "@/components/formularze/FormularzBezResetu";

export type StanCennika = { ok?: string; blad?: string } | undefined;
type Akcja = (s: StanCennika, f: FormData) => Promise<StanCennika>;

export function Komunikat({ s }: { s: StanCennika }) {
  if (s?.blad) return <span role="alert" className="text-sm font-semibold text-red-700">{s.blad}</span>;
  if (s?.ok) return <span role="status" className="text-sm text-emerald-700">{s.ok}</span>;
  return null;
}

export interface PozycjaFormularza {
  id: string;
  nazwa: string;
  jednostka: string;
  obecna: number | null;
  demo: boolean;
  /** Np. stawka regionalna do porównania. */
  odniesienie?: { tekst: string; odchylenie: number | null };
  linkHistorii: string;
}

const kwotaPola = (v: number | null) => (v == null ? "" : String(v).replace(".", ","));

/** Tabela stawek dla jednego zakresu (np. województwo, powiat, stawka ogólna) – zapis tylko zmienionych pozycji. */
export function FormularzStawek({ akcja, pozycje, ukryte, kolumnaOdniesienia }: {
  akcja: Akcja;
  pozycje: PozycjaFormularza[];
  ukryte: Record<string, string>;
  kolumnaOdniesienia?: string;
}) {
  const [s, wyslij, trwa] = useActionState(akcja, undefined);
  return (
    <FormularzBezResetu action={wyslij} stan={s} className="space-y-3">
      {Object.entries(ukryte).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <div className="karta relative overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="border-b border-ramka bg-biel/60 text-xs tracking-wide text-pomocniczy uppercase">
            <tr>
              <th className="px-4 py-3">Pozycja</th><th className="px-4 py-3">Jedn.</th><th className="px-4 py-3">Stawka brutto (zł)</th>
              {kolumnaOdniesienia && <th className="px-4 py-3">{kolumnaOdniesienia}</th>}
              <th className="px-4 py-3">Historia</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ramka">
            {pozycje.map((p) => (
              <tr key={p.id}>
                <td className="px-4 py-3 font-semibold">{p.nazwa} {p.demo && <span className="rounded-full bg-granat px-2 py-0.5 text-xs font-semibold text-biel">demo</span>}</td>
                <td className="px-4 py-3">{p.jednostka}</td>
                <td className="px-4 py-3">
                  <input name={`k_${p.id}`} defaultValue={kwotaPola(p.obecna)} inputMode="decimal" aria-label={`Stawka brutto: ${p.nazwa}`} placeholder="brak – wycena po kontakcie" className="pole !min-h-10 w-48" />
                </td>
                {kolumnaOdniesienia && (
                  <td className="px-4 py-3">
                    {p.odniesienie?.tekst ?? "—"}
                    {p.odniesienie?.odchylenie != null && (
                      <span className={`ml-2 font-semibold ${p.odniesienie.odchylenie > 0 ? "text-red-700" : p.odniesienie.odchylenie < 0 ? "text-dotacja" : ""}`}>
                        {p.odniesienie.odchylenie > 0 ? "+" : ""}{Math.round(p.odniesienie.odchylenie)}%
                      </span>
                    )}
                  </td>
                )}
                <td className="px-4 py-3"><Link className="link" href={p.linkHistorii}>pokaż</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-pomocniczy">Puste pole = brak stawki (klient zobaczy „wycena po kontakcie” albo stawkę z kolejnego cennika). Wyczyszczenie pola usuwa stawkę – w historii zostaje wpis.</p>
      <div className="flex flex-wrap items-center gap-3">
        <button className="przycisk" disabled={trwa}>{trwa ? "Zapisywanie…" : "Zapisz stawki"}</button>
        <Komunikat s={s} />
      </div>
    </FormularzBezResetu>
  );
}

/** Tabela historii zmian jednej pozycji w danym zakresie (najnowsze na górze). */
export function HistoriaStawki({ tytul, wiersze, zamknij }: {
  tytul: string;
  wiersze: { id: string; kiedy: string; kwota: string; zmienil: string; demo: boolean }[];
  zamknij: string;
}) {
  return (
    <section className="karta mt-6 p-5" aria-labelledby="historia">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 id="historia" className="text-lg">{tytul}</h2>
        <Link className="link text-sm" href={zamknij}>zamknij</Link>
      </div>
      {wiersze.length === 0 ? <p className="text-sm text-pomocniczy">Brak zmian w tym zakresie.</p> : (
        <ol className="divide-y divide-ramka text-sm">
          {wiersze.map((w, i) => (
            <li key={w.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span>{w.kiedy}{i === 0 && <span className="ml-2 text-xs font-semibold text-emerald-700">obowiązuje</span>}</span>
              <span className="font-semibold">{w.kwota}</span>
              <span className="text-pomocniczy">{w.zmienil}{w.demo && " · demo"}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
