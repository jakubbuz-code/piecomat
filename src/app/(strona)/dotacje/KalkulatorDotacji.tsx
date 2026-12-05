"use client";

import { useState } from "react";
import { kategorie } from "@/lib/demo/katalog";
import { Uwaga } from "@/components/ui/Sekcja";
import { Demo } from "@/components/ui/Odznaka";
import { kwota } from "@/lib/format";
import { etykietyPoziomow, szacunekDotacji, type RegulaDotacjiWiersz, type SzacunekDotacji } from "@/lib/dotacje/reguly";

interface Wynik { zrodlo: string; szacunek: SzacunekDotacji | null }

/** Kalkulator dotacji: liczy według reguły obowiązującej dziś (z bazy). Bez kwot w regule – „do weryfikacji”. */
export function KalkulatorDotacji({ regula }: { regula: RegulaDotacjiWiersz | null }) {
  const [wynik, setWynik] = useState<Wynik | null>(null);
  const [blad, setBlad] = useState("");

  function wyslij(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const surowy = String(f.get("dochod") ?? "").replace(/\s/g, "").replace(",", ".");
    const dochod = Number(surowy);
    const osoby = Number(f.get("osoby"));
    if (surowy === "" || !Number.isFinite(dochod) || dochod < 0) { setBlad("Podaj dochód na osobę (może być przybliżony)."); setWynik(null); return; }
    if (!Number.isInteger(osoby) || osoby < 1 || osoby > 20) { setBlad("Podaj liczbę osób w gospodarstwie (od 1 do 20)."); setWynik(null); return; }
    setBlad("");
    const zrodlo = String(f.get("zrodlo") ?? "");
    const g = String(f.get("gospodarstwo") ?? "");
    const gospodarstwo = g === "jednoosobowe" || g === "wieloosobowe" ? g : osoby === 1 ? "jednoosobowe" : "wieloosobowe";
    const szacunek = zrodlo
      ? szacunekDotacji(regula, { kategoria: zrodlo, data: new Date(), zMontazem: true, dochodNaOsobe: dochod, gospodarstwo })
      : null;
    setWynik({ zrodlo: kategorie.find((k) => k.slug === zrodlo)?.nazwa ?? "nie wybrano", szacunek });
  }

  const s = wynik?.szacunek;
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
            <option value="nie_wiem">Nie wiem (ustalimy z liczby osób)</option>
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
          <p className="text-sm font-semibold tracking-wide text-dotacja uppercase">Wynik {s?.demo && <Demo />}</p>
          {!s ? (
            <p className="mt-2 font-naglowek text-xl font-extrabold">Wybierz źródło ciepła, żeby sprawdzić dotację.</p>
          ) : s.kwota != null ? (
            <>
              <p className="mt-2 font-naglowek text-3xl font-extrabold text-dotacja">do {kwota(s.kwota)}*</p>
              <p className="mt-1 text-sm text-pomocniczy">Poziom dofinansowania: {s.poziom ? etykietyPoziomow[s.poziom] : "—"} · {s.powod}</p>
            </>
          ) : s.status === "niekwalifikowane" ? (
            <div className="mt-3"><Uwaga rodzaj="ostrzezenie">{s.powod[0].toUpperCase() + s.powod.slice(1)}.</Uwaga></div>
          ) : (
            <>
              <p className="mt-2 font-naglowek text-xl font-extrabold">Nie pokazujemy kwoty – {s.powod}.</p>
              <p className="mt-2 text-sm text-pomocniczy">Nie wymyślamy progów ani kwot, bo błędny szacunek mógłby wprowadzić Cię w błąd.</p>
            </>
          )}
          <p className="mt-3 text-sm text-pomocniczy">Wybrane źródło: {wynik.zrodlo}. * Szacunek; decyzję o dofinansowaniu podejmuje fundusz.</p>
        </section>
      )}
    </div>
  );
}
