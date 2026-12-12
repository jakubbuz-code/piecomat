import { dataPolska, type Zrodlo } from "@/lib/tresci/zrodla";

/** Lista oficjalnych źródeł z datą sprawdzenia („Nie zgadujemy” – skąd to wiemy). */
export function Zrodla({ zrodla, tytul = "Źródła", className = "" }: { zrodla: Zrodlo[]; tytul?: string; className?: string }) {
  if (zrodla.length === 0) return null;
  return (
    <div className={`rounded-xl bg-biel px-3 py-2 text-xs text-pomocniczy ${className}`}>
      <p className="font-semibold text-granat">{tytul}</p>
      <ul className="mt-1 space-y-1">
        {zrodla.map((z) => (
          <li key={z.url} className="break-words">
            <a href={z.url} className="link font-medium" target="_blank" rel="noopener noreferrer">{z.nazwa}</a>
            {z.sprawdzono && <span> – sprawdzono {dataPolska(z.sprawdzono)}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}
