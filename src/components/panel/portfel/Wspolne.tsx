import { Odznaka } from "@/components/ui/Odznaka";
import { dataGodzina } from "@/lib/format";
import { ETYKIETY_FAKTURY, type StatusFaktury } from "@/lib/portfel/faktury";
import { zlote } from "@/lib/portfel/ustawienia";

export const ETYKIETY_WPISU = {
  DOLADOWANIE: "doładowanie",
  OPLATA_ZAPYTANIE: "opłata za umówione spotkanie",
  ZWROT_ZAPYTANIE: "zwrot (uznane zgłoszenie)",
  KOREKTA: "korekta nadzoru",
} as const;

export const ETYKIETY_PLATNOSCI = { OCZEKUJE: "oczekuje", OPLACONA: "opłacona", ANULOWANA: "anulowana" } as const;

export function OdznakaFaktury({ status }: { status: StatusFaktury }) {
  const r = status === "PRZYJETA" ? "ok" : status === "ODRZUCONA" ? "blad" : status === "WYSLANA" ? "weryfikacja" : "neutralna";
  return <Odznaka rodzaj={r}>{ETYKIETY_FAKTURY[status]}</Odznaka>;
}

export interface WierszWpisu {
  id: string;
  rodzaj: keyof typeof ETYKIETY_WPISU;
  kwotaGrosze: number;
  saldoPoGrosze: bigint;
  demo: boolean;
  opis: string | null;
  uzasadnienie: string | null;
  kto: string;
  utworzono: Date;
}

/** Historia operacji portfela (instalator i nadzór). */
export function HistoriaPortfela({ wpisy, pokazKto = false }: { wpisy: WierszWpisu[]; pokazKto?: boolean }) {
  if (!wpisy.length) return <p className="karta p-5 text-sm text-pomocniczy">Brak operacji w portfelu.</p>;
  return (
    <div className="karta overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead className="border-b border-ramka text-pomocniczy">
          <tr><th className="px-4 py-3">Data</th><th className="px-4 py-3">Operacja</th><th className="px-4 py-3 text-right">Kwota</th><th className="px-4 py-3 text-right">Saldo po</th>{pokazKto && <th className="px-4 py-3">Kto</th>}</tr>
        </thead>
        <tbody className="divide-y divide-ramka">
          {wpisy.map((w) => (
            <tr key={w.id}>
              <td className="px-4 py-3 whitespace-nowrap">{dataGodzina(w.utworzono)}</td>
              <td className="px-4 py-3">
                <span className="font-semibold">{ETYKIETY_WPISU[w.rodzaj]}</span>{w.demo && <> <Odznaka rodzaj="weryfikacja">demo</Odznaka></>}
                {w.opis && <span className="block text-pomocniczy">{w.opis}</span>}
                {w.uzasadnienie && <span className="block text-pomocniczy">Uzasadnienie: {w.uzasadnienie}</span>}
              </td>
              <td className={`px-4 py-3 text-right font-semibold whitespace-nowrap ${w.kwotaGrosze < 0 ? "text-red-700" : "text-emerald-800"}`}>{w.kwotaGrosze > 0 ? "+" : ""}{zlote(w.kwotaGrosze)}</td>
              <td className="px-4 py-3 text-right whitespace-nowrap">{zlote(w.saldoPoGrosze)}</td>
              {pokazKto && <td className="px-4 py-3">{w.kto}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
