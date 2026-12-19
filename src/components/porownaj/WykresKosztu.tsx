"use client";

import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { kwota } from "@/lib/format";

export interface SeriaWykresu {
  klucz: string;
  nazwa: string;
  kolor: string;
  /** Linia przerywana, gdy kolory są zbliżone (drewno vs pellet). */
  kreska?: string;
}

interface Props {
  dane: Record<string, number | null>[];
  serie: SeriaWykresu[];
}

/** Koszt łączny = zakup z montażem (jeśli znany, inaczej 0) + roczny koszt energii × lata. Wartości pokazowe. */
export function WykresKosztu({ dane, serie }: Props) {
  return (
    <div className="h-80 w-full md:h-96" role="img" aria-label="Wykres kosztu łącznego ogrzewania w czasie dla czterech technologii (wartości pokazowe)">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={dane} margin={{ top: 8, right: 16, bottom: 8, left: 8 }}>
          <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" />
          <XAxis dataKey="rok" tick={{ fontSize: 12 }} label={{ value: "Lata", position: "insideBottom", offset: -4, fontSize: 12 }} height={40} />
          <YAxis tick={{ fontSize: 12 }} tickFormatter={(v: number) => `${Math.round(v / 1000)} tys.`} width={64} label={{ value: "zł", angle: -90, position: "insideLeft", fontSize: 12 }} />
          <Tooltip formatter={(v) => (typeof v === "number" ? kwota(v) : "brak danych")} labelFormatter={(l) => `Rok ${l}`} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          {serie.map((s) => (
            <Line key={s.klucz} type="monotone" dataKey={s.klucz} name={s.nazwa} stroke={s.kolor} strokeWidth={2.5} strokeDasharray={s.kreska} dot={false} connectNulls={false} />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
