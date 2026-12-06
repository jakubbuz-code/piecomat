"use client";

import { useActionState } from "react";
import { usunDaneOsoby, zapiszRetencje, type Stan } from "./akcje";
import type { UstawieniaRetencji } from "@/lib/rodo/retencja";
import { FormularzBezResetu } from "@/components/formularze/FormularzBezResetu";

const Kom = ({ s }: { s: Stan }) => s?.blad ? <p role="alert" className="text-sm font-semibold text-red-700">{s.blad}</p> : s?.ok ? <p role="status" className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{s.ok}</p> : null;

export function UsunDane({ q, ile }: { q: string; ile: number }) {
  const [s, akcja, trwa] = useActionState(usunDaneOsoby.bind(null, q), undefined);
  if (s?.ok) return <Kom s={s} />;
  return (
    <FormularzBezResetu action={akcja} stan={s} className="space-y-3">
      <label className="etykieta" htmlFor="podstawa">Podstawa (skąd żądanie, kiedy)</label>
      <input id="podstawa" name="podstawa" className="pole" maxLength={300} required placeholder="np. e-mail klienta z 5.12.2026" defaultValue={s?.podstawa} key={s?.podstawa} />
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="potwierdzam" className="mt-1" /> Rozumiem, że dane kontaktowe z {ile} zapytań zostaną trwale usunięte, a zostaną tylko dane statystyczne.</label>
      <button className="przycisk-drugi border-red-300 text-red-700" disabled={trwa}>{trwa ? "Usuwam…" : "Usuń dane osoby"}</button>
      <Kom s={s} />
    </FormularzBezResetu>
  );
}

function Pole({ id, et, v, jedn }: { id: string; et: string; v: number | null; jedn: string }) {
  return (
    <div><label className="etykieta" htmlFor={id}>{et} ({jedn})</label>
      <input id={id} name={id} type="number" min={1} className="pole" defaultValue={v ?? ""} placeholder="nie usuwaj (do ustalenia)" /></div>
  );
}

export function Retencja({ u, zatwierdzil }: { u: UstawieniaRetencji; zatwierdzil: string | null }) {
  const [s, akcja, trwa] = useActionState(zapiszRetencje, undefined);
  return (
    <FormularzBezResetu action={akcja} stan={s} className="karta space-y-4 p-5">
      <div className="grid gap-4 md:grid-cols-3 [&>*]:min-w-0">
        <Pole id="zapytaniaMies" et="Dane klienta w zapytaniach" v={u.zapytaniaMies} jedn="miesiące" />
        <Pole id="dostarczeniaMies" et="Logi dostarczeń" v={u.dostarczeniaMies} jedn="miesiące" />
        <Pole id="kodySmsDni" et="Kody SMS po wygaśnięciu" v={u.kodySmsDni} jedn="dni" />
        <Pole id="emaileMies" et="Skrzynka nadawcza e-mail" v={u.emaileMies ?? null} jedn="miesiące" />
        <Pole id="poradnikMies" et="Zapisy na poradnik PDF" v={u.poradnikMies ?? null} jedn="miesiące" />
      </div>
      <p className="text-xs text-pomocniczy">Puste pole = dane nie są usuwane automatycznie. Okresy ustal z inspektorem ochrony danych.{zatwierdzil ? ` Ostatnio zmienił: ${zatwierdzil}.` : ""} Zdjęcia domu i nagrania rozmów dojdą z tymi modułami.</p>
      <button className="przycisk" disabled={trwa}>Zapisz okresy</button>
      <Kom s={s} />
    </FormularzBezResetu>
  );
}
