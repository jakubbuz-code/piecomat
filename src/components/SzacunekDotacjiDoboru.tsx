"use client";

import { useState } from "react";
import { Uwaga } from "@/components/ui/Sekcja";
import { Demo } from "@/components/ui/Odznaka";
import { kwota } from "@/lib/format";
import { etykietyPoziomow, parsujDochod, szacunekDotacji, type Gospodarstwo, type RegulaDotacjiWiersz, type SzacunekDotacji } from "@/lib/dotacje/reguly";
import type { TakNie } from "@/lib/typy";

/**
 * Szacunek dotacji w wyniku doboru – liczony wyłącznie w przeglądarce.
 * Dochód nie trafia do adresu strony, linków, PDF ani zapytania do instalatora.
 */
export function SzacunekDotacjiDoboru({ regula, kategoria, listaZum, koszt }: {
  regula: RegulaDotacjiWiersz | null;
  kategoria: string;
  listaZum?: TakNie;
  koszt: number | null;
}) {
  const [dochod, setDochod] = useState("");
  const [gosp, setGosp] = useState<Gospodarstwo>("wieloosobowe");
  const [wynik, setWynik] = useState<SzacunekDotacji | null>(null);
  const [blad, setBlad] = useState("");

  function przelicz(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const n = parsujDochod(dochod);
    if (n == null) {
      setBlad("Podaj dochód na osobę: liczba do 1 000 000 zł, najwyżej 2 miejsca po przecinku.");
      setWynik(null);
      return;
    }
    setBlad("");
    setWynik(szacunekDotacji(regula, { kategoria, data: new Date(), zMontazem: true, listaZum, koszt, dochodNaOsobe: n, gospodarstwo: gosp }));
  }

  return (
    <form className="karta space-y-3 p-5" onSubmit={przelicz} aria-label="Szacunek dotacji" noValidate>
      <p className="text-sm font-semibold">Policz szacunek dotacji Czyste Powietrze</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="dochod" className="etykieta">Dochód na osobę (zł/mies.)</label>
          <input id="dochod" inputMode="decimal" autoComplete="off" className="pole" value={dochod} onChange={(e) => setDochod(e.target.value)} placeholder="np. 2500" />
        </div>
        <div>
          <label htmlFor="gosp" className="etykieta">Gospodarstwo</label>
          <select id="gosp" className="pole" value={gosp} onChange={(e) => setGosp(e.target.value as Gospodarstwo)}>
            <option value="wieloosobowe">wieloosobowe</option>
            <option value="jednoosobowe">jednoosobowe</option>
          </select>
        </div>
      </div>
      {blad && <p className="text-sm font-semibold text-red-700" role="alert">{blad}</p>}
      <button type="submit" className="przycisk-drugi w-full">Przelicz dotację</button>
      {wynik && (
        <div aria-live="polite" className="text-sm">
          {wynik.kwota != null ? (
            <p>
              <span className="font-naglowek text-xl font-extrabold text-dotacja">do {kwota(wynik.kwota)}*</span>{" "}
              {wynik.demo && <Demo />}
              <span className="mt-1 block text-pomocniczy">Poziom: {wynik.poziom ? etykietyPoziomow[wynik.poziom] : "—"} · {wynik.powod}</span>
            </p>
          ) : wynik.status === "niekwalifikowane" ? (
            <Uwaga rodzaj="ostrzezenie">{wynik.powod[0].toUpperCase() + wynik.powod.slice(1)}.</Uwaga>
          ) : (
            <p className="font-semibold">Nie pokazujemy kwoty – {wynik.powod}.</p>
          )}
        </div>
      )}
      <p className="text-xs text-pomocniczy">Liczymy w Twojej przeglądarce – dochodu nie zapisujemy ani nie wysyłamy. Kwotę pokażemy tylko wtedy, gdy reguły programu są uzupełnione z dokumentów NFOŚiGW. * Decyzję podejmuje fundusz.</p>
    </form>
  );
}
