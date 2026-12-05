"use client";
import { useState } from "react";

export const KOMUNIKAT_DEMO = "W wersji pokazowej zmiany nie są zapisywane.";

/** Formularz bez zapisu – po wysłaniu pokazuje komunikat demo. */
export function FormularzDemo({ children, przycisk, komunikat = KOMUNIKAT_DEMO, drugi = false, className = "" }: {
  children?: React.ReactNode; przycisk: string; komunikat?: string; drugi?: boolean; className?: string;
}) {
  const [info, ustawInfo] = useState<string | null>(null);
  return (
    <form onSubmit={(e) => { e.preventDefault(); ustawInfo(komunikat); }} className={className}>
      {children}
      <button type="submit" className={`${drugi ? "przycisk-drugi" : "przycisk"} mt-3`}>{przycisk}</button>
      {info && <p role="status" className="mt-2 rounded-xl bg-popiol px-3 py-2 text-sm text-granat">{info}</p>}
    </form>
  );
}

/** Pojedynczy przycisk z wynikiem pokazowym. */
export function PrzyciskDemo({ etykieta, wynik = KOMUNIKAT_DEMO, drugi = true }: { etykieta: string; wynik?: string; drugi?: boolean }) {
  const [info, ustawInfo] = useState<string | null>(null);
  return (
    <div>
      <button type="button" onClick={() => ustawInfo(wynik)} className={drugi ? "przycisk-drugi" : "przycisk"}>{etykieta}</button>
      {info && <p role="status" className="mt-2 rounded-xl bg-popiol px-3 py-2 text-sm text-granat">{info}</p>}
    </div>
  );
}

/** Przełącznik (checkbox) bez zapisu. */
export function PrzelacznikDemo({ etykieta, domyslnie = false, opis }: { etykieta: string; domyslnie?: boolean; opis?: string }) {
  const [wl, ustawWl] = useState(domyslnie);
  const [zmiana, ustawZmiane] = useState(false);
  return (
    <div>
      <label className="flex cursor-pointer items-center gap-3">
        <input type="checkbox" checked={wl} onChange={(e) => { ustawWl(e.target.checked); ustawZmiane(true); }} className="h-5 w-5 accent-[var(--color-zar)]" />
        <span className="font-semibold">{etykieta}</span>
      </label>
      {opis && <p className="mt-1 text-sm text-pomocniczy">{opis}</p>}
      {zmiana && <p role="status" className="mt-2 rounded-xl bg-popiol px-3 py-2 text-sm">{KOMUNIKAT_DEMO}</p>}
    </div>
  );
}
