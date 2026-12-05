"use client";

import { useActionState } from "react";
import { akcjaKonfiguracja, akcjaOcenPlik, akcjaStatus, akcjaZglos, type Stan } from "@/app/(panele)/instalator/zapytania/[id]/akcje";

const Komunikat = ({ s }: { s: Stan }) =>
  s?.blad ? <p role="alert" className="mt-2 text-sm font-semibold text-red-700">{s.blad}</p>
  : s?.ok ? <p role="status" className="mt-2 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{s.ok}</p> : null;

export function PrzyjmijOdrzuc({ numer, powody }: { numer: string; powody: string[] }) {
  const [s, akcja, trwa] = useActionState(akcjaStatus.bind(null, numer), undefined);
  return (
    <div className="space-y-4">
      <form action={akcja}>
        <input type="hidden" name="status" value="PRZYJETE" />
        <button className="przycisk w-full" disabled={trwa}>Przyjmij zapytanie</button>
      </form>
      <form action={akcja} className="space-y-2 border-t border-popiol pt-4">
        <input type="hidden" name="status" value="ODRZUCONE" />
        <label className="etykieta" htmlFor="powod-odrzucenia">Powód odrzucenia</label>
        <select id="powod-odrzucenia" name="powod" className="pole" required defaultValue="">
          <option value="" disabled>Wybierz…</option>
          {powody.map((p) => <option key={p}>{p}</option>)}
        </select>
        <button className="przycisk-drugi w-full" disabled={trwa}>Odrzuć</button>
      </form>
      <Komunikat s={s} />
    </div>
  );
}

export function ZmianaStatusu({ numer, statusy }: { numer: string; statusy: [string, string][] }) {
  const [s, akcja, trwa] = useActionState(akcjaStatus.bind(null, numer), undefined);
  return (
    <form action={akcja} className="space-y-2">
      <label className="etykieta" htmlFor="status">Nowy status</label>
      <select id="status" name="status" className="pole" required defaultValue="">
        <option value="" disabled>Wybierz…</option>
        {statusy.map(([k, e]) => <option key={k} value={k}>{e}</option>)}
      </select>
      <button className="przycisk w-full" disabled={trwa}>{trwa ? "Zapisuję…" : "Zmień status"}</button>
      <Komunikat s={s} />
    </form>
  );
}

export function ZglosNiepoprawne({ numer, powody }: { numer: string; powody: readonly string[] }) {
  const [s, akcja, trwa] = useActionState(akcjaZglos.bind(null, numer), undefined);
  if (s?.ok) return <Komunikat s={s} />;
  return (
    <form action={akcja} className="space-y-2">
      <label className="etykieta" htmlFor="powod-zgloszenia">Powód</label>
      <select id="powod-zgloszenia" name="powod" className="pole" required defaultValue="">
        <option value="" disabled>Wybierz…</option>
        {powody.map((p) => <option key={p}>{p}</option>)}
      </select>
      <label className="etykieta" htmlFor="opis-zgloszenia">Opis (co się stało)</label>
      <textarea id="opis-zgloszenia" name="opis" className="pole min-h-24" maxLength={1000} placeholder="Np. numer nieaktywny, trzy próby kontaktu 5.12." />
      <button className="przycisk-drugi w-full" disabled={trwa}>{trwa ? "Wysyłam…" : "Zgłoś jako niepoprawne"}</button>
      <Komunikat s={s} />
    </form>
  );
}

export function WeryfikacjaKonfiguracji({ numer }: { numer: string }) {
  const [s, akcja, trwa] = useActionState(akcjaKonfiguracja.bind(null, numer), undefined);
  return (
    <form action={akcja} className="space-y-2">
      <label className="etykieta" htmlFor="uwagi-konf">Uwagi / opis poprawek</label>
      <textarea id="uwagi-konf" name="uwagi" className="pole min-h-20" maxLength={2000} placeholder="Przy poprawce opisz zmiany (urządzenie, moc, BOM, elementy kominowe)." />
      <div className="grid gap-2">
        <button name="decyzja" value="ZATWIERDZONA" className="przycisk" disabled={trwa}>Zatwierdź konfigurację</button>
        <button name="decyzja" value="POPRAWIONA" className="przycisk-drugi" disabled={trwa}>Zapisz poprawioną konfigurację</button>
        <button name="decyzja" value="OGLEDZINY" className="przycisk-drugi" disabled={trwa}>Zleć oględziny</button>
      </div>
      <Komunikat s={s} />
    </form>
  );
}

export function OcenaPliku({ numer, plikId }: { numer: string; plikId: string }) {
  const [s, akcja, trwa] = useActionState(akcjaOcenPlik.bind(null, numer, plikId), undefined);
  return (
    <form action={akcja} className="mt-2 space-y-1">
      <input name="notatka" className="pole h-9 py-1 text-xs" placeholder="Powód odrzucenia" aria-label="Powód odrzucenia pliku" maxLength={500} />
      <div className="flex gap-2">
        <button name="status" value="ZIELONY" className="przycisk-drugi px-3 py-1 text-xs" disabled={trwa}>OK</button>
        <button name="status" value="CZERWONY" className="przycisk-drugi px-3 py-1 text-xs" disabled={trwa}>Odrzuć</button>
      </div>
      <Komunikat s={s} />
    </form>
  );
}
