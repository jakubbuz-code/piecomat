"use client";

import { useActionState, useEffect, useState } from "react";
import { akcjaSpotkanie, akcjaStracony, akcjaZadzwon, type Stan } from "@/app/(panele)/instalator/zapytania/[id]/akcje";
import { FormularzBezResetu } from "@/components/formularze/FormularzBezResetu";

const Komunikat = ({ s }: { s: Stan }) =>
  s?.blad ? <p role="alert" className="mt-2 text-sm font-semibold text-red-700">{s.blad}</p>
  : s?.ok ? <p role="status" className="mt-2 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{s.ok}</p> : null;

/** Licznik do terminu umówienia spotkania (odświeżany co 30 s; na telefonie widoczny na górze karty). */
export function Odliczanie({ termin }: { termin: string }) {
  const [teraz, ustaw] = useState<number | null>(null);
  useEffect(() => {
    const t = () => ustaw(Date.now());
    t();
    const i = setInterval(t, 30_000);
    return () => clearInterval(i);
  }, []);
  if (teraz == null) return <span>…</span>;
  const ms = new Date(termin).getTime() - teraz;
  if (ms <= 0) return <span>termin minął</span>;
  const min = Math.floor(ms / 60_000), h = Math.floor(min / 60), m = min % 60;
  return <span>{h > 0 ? `${h} h ` : ""}{m} min</span>;
}

export function ZadzwonDoKlienta({ numer, aktywny, powod }: { numer: string; aktywny: boolean; powod: string | null }) {
  const [s, akcja, trwa] = useActionState(akcjaZadzwon.bind(null, numer), undefined);
  return (
    <FormularzBezResetu action={akcja} stan={s}>
      <button className="przycisk min-h-12 w-full text-base" disabled={trwa || !aktywny}>{trwa ? "Łączę…" : "Zadzwoń do klienta"}</button>
      {!aktywny && powod && <p className="mt-2 text-xs text-pomocniczy">{powod}</p>}
      <Komunikat s={s} />
    </FormularzBezResetu>
  );
}

export function SpotkanieUmowione({ numer, mozna, minTermin }: { numer: string; mozna: boolean; minTermin: string }) {
  const [s, akcja, trwa] = useActionState(akcjaSpotkanie.bind(null, numer), undefined);
  return (
    <FormularzBezResetu action={akcja} stan={s} className="space-y-2">
      <label className="etykieta" htmlFor="termin-spotkania">Data i godzina spotkania</label>
      <input id="termin-spotkania" name="termin" type="datetime-local" required min={minTermin} className="pole min-h-12" disabled={!mozna} />
      <button className="przycisk min-h-12 w-full text-base" disabled={trwa || !mozna}>{trwa ? "Zapisuję…" : "Spotkanie umówione"}</button>
      {!mozna && <p className="text-xs text-pomocniczy">Aktywne po odebranej rozmowie z klientem przez centralkę.</p>}
      <Komunikat s={s} />
    </FormularzBezResetu>
  );
}

export function KontaktStracony({ numer, powody, probySpelnione, odebrana }: { numer: string; powody: [string, string][]; probySpelnione: boolean; odebrana: boolean }) {
  const [s, akcja, trwa] = useActionState(akcjaStracony.bind(null, numer), undefined);
  const [powod, ustawPowod] = useState("");
  const dostepny = (k: string) => (k === "brak_kontaktu" ? probySpelnione : odebrana);
  const aktywny = probySpelnione || odebrana;
  return (
    <FormularzBezResetu action={akcja} stan={s} className="space-y-2" onSubmit={(e) => { if (!confirm("Zapytanie przejdzie do kolejnej firmy i stracisz do niego dostęp. Kontynuować?")) e.preventDefault(); }}>
      <label className="etykieta" htmlFor="powod-stracony">Powód</label>
      <select id="powod-stracony" name="powod" className="pole min-h-12" required value={powod} onChange={(e) => ustawPowod(e.target.value)} disabled={!aktywny}>
        <option value="" disabled>Wybierz…</option>
        {powody.map(([k, e]) => <option key={k} value={k} disabled={!dostepny(k)}>{e}{dostepny(k) ? "" : " – niedostępne"}</option>)}
      </select>
      {powod && powod !== "brak_kontaktu" && (
        <>
          <label className="etykieta" htmlFor="opis-stracony">Opis {powod === "inne" ? "(wymagany)" : "(opcjonalnie)"}</label>
          <textarea id="opis-stracony" name="opis" className="pole min-h-20" maxLength={1000} required={powod === "inne"} />
        </>
      )}
      <button className="przycisk-drugi min-h-12 w-full" disabled={trwa || !aktywny}>{trwa ? "Zapisuję…" : "Kontakt stracony"}</button>
      {!aktywny && <p className="text-xs text-pomocniczy">Aktywne po wymaganej liczbie prób połączenia albo po odebranej rozmowie (z powodem).</p>}
      <Komunikat s={s} />
    </FormularzBezResetu>
  );
}
