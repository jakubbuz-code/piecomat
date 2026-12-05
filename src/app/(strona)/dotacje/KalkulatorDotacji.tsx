"use client";

import { useState } from "react";
import { kategorie } from "@/lib/demo/katalog";
import { Uwaga } from "@/components/ui/Sekcja";

interface Wynik { zrodlo: string; uwagi: string[] }

export function KalkulatorDotacji() {
  const [wynik, setWynik] = useState<Wynik | null>(null);
  const [blad, setBlad] = useState("");

  function wyslij(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const dochod = Number(String(f.get("dochod") ?? "").replace(",", "."));
    const osoby = Number(f.get("osoby"));
    if (!Number.isFinite(dochod) || dochod < 0 || String(f.get("dochod") ?? "") === "") { setBlad("Podaj dochód na osobę (może być przybliżony)."); setWynik(null); return; }
    if (!Number.isInteger(osoby) || osoby < 1 || osoby > 20) { setBlad("Podaj liczbę osób w gospodarstwie (od 1 do 20)."); setWynik(null); return; }
    setBlad("");
    const zrodlo = String(f.get("zrodlo") ?? "");
    const uwagi: string[] = [];
    if (zrodlo === "kociol-gazowy") uwagi.push("Kotły gazowe nie są wspierane w programie.");
    if (zrodlo === "ogrzewanie-elektryczne") uwagi.push("Od 1.01.2027 program nie wspiera ogrzewania elektrycznego innego niż pompy ciepła.");
    setWynik({ zrodlo: kategorie.find((k) => k.slug === zrodlo)?.nazwa ?? "nie wybrano", uwagi });
  }

  return (
    <div className="space-y-4">
      <form onSubmit={wyslij} className="karta space-y-4 p-5 md:p-6" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="dochod" className="etykieta">Dochód na osobę (zł miesięcznie)</label>
            <input id="dochod" name="dochod" className="pole" inputMode="decimal" placeholder="np. 2500" />
          </div>
          <div>
            <label htmlFor="osoby" className="etykieta">Liczba osób w gospodarstwie</label>
            <input id="osoby" name="osoby" type="number" min={1} max={20} defaultValue={1} className="pole" />
          </div>
        </div>
        <div>
          <label htmlFor="gospodarstwo" className="etykieta">Rodzaj gospodarstwa</label>
          <select id="gospodarstwo" name="gospodarstwo" className="pole" defaultValue="wieloosobowe">
            <option value="wieloosobowe">Wieloosobowe</option>
            <option value="jednoosobowe">Jednoosobowe</option>
            <option value="nie_wiem">Nie wiem</option>
          </select>
        </div>
        <div>
          <label htmlFor="zrodlo" className="etykieta">Wybrane źródło ciepła</label>
          <select id="zrodlo" name="zrodlo" className="pole" defaultValue="">
            <option value="">Jeszcze nie wiem</option>
            {kategorie.map((k) => <option key={k.slug} value={k.slug}>{k.nazwa}</option>)}
          </select>
        </div>
        {blad && <p className="text-sm font-semibold text-red-700" role="alert">{blad}</p>}
        <button type="submit" className="przycisk w-full bg-dotacja hover:bg-dotacja/90">Sprawdź dotację</button>
      </form>

      {wynik && (
        <section className="karta border-dotacja/30 p-5 md:p-6" aria-live="polite">
          <p className="text-sm font-semibold tracking-wide text-dotacja uppercase">Wynik</p>
          <p className="mt-2 font-naglowek text-xl font-extrabold">Reguły programu czekają na uzupełnienie z dokumentów NFOŚiGW – nie pokazujemy kwoty.</p>
          <p className="mt-2 text-sm text-pomocniczy">Wybrane źródło: {wynik.zrodlo}. Nie wymyślamy progów ani kwot, bo błędny szacunek mógłby wprowadzić Cię w błąd.</p>
          {wynik.uwagi.map((u) => <div key={u} className="mt-3"><Uwaga rodzaj="ostrzezenie">{u}</Uwaga></div>)}
        </section>
      )}
    </div>
  );
}
