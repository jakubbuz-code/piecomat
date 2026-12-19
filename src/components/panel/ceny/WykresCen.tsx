"use client";

import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export interface PunktCeny { data: string; [seria: string]: number | string | null }

const KOLORY = ["#0f2a44", "#e8590c", "#2b8a3e", "#5f3dc4", "#c2255c", "#1971c2"];
const zl = new Intl.NumberFormat("pl-PL", { style: "currency", currency: "PLN", maximumFractionDigits: 2 });

/** Historia cen produktu: osobna linia dla każdego źródła (hurtownie – zakup netto, cena z panelu – brutto). */
export function WykresCen({ dane, serie }: { dane: PunktCeny[]; serie: { klucz: string; nazwa: string }[] }) {
  return (
    <div className="h-72 w-full" role="img" aria-label="Wykres historii cen produktu według źródła">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={dane} margin={{ top: 8, right: 16, bottom: 8, left: 8 }}>
          <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" />
          <XAxis dataKey="data" tick={{ fontSize: 12 }} />
          <YAxis tick={{ fontSize: 12 }} width={80} tickFormatter={(v: number) => zl.format(v)} />
          <Tooltip formatter={(v) => (typeof v === "number" ? zl.format(v) : "brak danych")} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          {serie.map((s, i) => (
            <Line key={s.klucz} type="stepAfter" dataKey={s.klucz} name={s.nazwa} stroke={KOLORY[i % KOLORY.length]} strokeWidth={2} dot connectNulls />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
