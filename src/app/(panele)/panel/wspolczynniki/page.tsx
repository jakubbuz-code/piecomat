import { Demo, Odznaka } from "@/components/ui/Odznaka";
import { Tabela, TytulPanelu } from "@/components/panel/Powloka";
import { KomunikatDemo, PrzyciskDemo, Sekcja } from "@/components/panel/nadzor/Wspolne";
import { konfiguracja, type Zrodlo } from "@/lib/konfiguracja";
import { wartosc } from "@/lib/format";

const rodzaj: Record<Zrodlo, "zum" | "demo" | "partner"> = { spec: "zum", demo: "demo", nadzor: "partner" };

function pokaz(v: unknown): string {
  if (v == null) return "do uzupełnienia";
  if (typeof v === "number" || typeof v === "string" || typeof v === "boolean") return wartosc(v);
  if (Array.isArray(v)) return v.map((x) => (typeof x === "object" && x ? `${(x as { etykieta?: string }).etykieta ?? ""}: ${JSON.stringify((x as { wm2?: unknown }).wm2)} W/m²` : String(x))).join("; ");
  return Object.entries(v as Record<string, unknown>).map(([k, x]) => `${k}: ${typeof x === "object" && x ? JSON.stringify(x) : String(x)}`).join("; ");
}

export default function Wspolczynniki() {
  const wiersze = Object.entries(konfiguracja);
  return (
    <>
      <TytulPanelu tytul="Współczynniki obliczeń" opis="Wartości używane w doborze i porównaniach. Każda ma oznaczone źródło." akcje={<Demo />} />
      <KomunikatDemo>W wersji pokazowej zmiany nie są zapisywane. Wartości „demo” nie są do użycia produkcyjnego.</KomunikatDemo>
      <p className="mt-3 text-sm text-pomocniczy">Źródło: <Odznaka rodzaj="zum">spec</Odznaka> wartość orientacyjna ze specyfikacji, <Odznaka rodzaj="demo">demo</Odznaka> pokazowa, <Odznaka rodzaj="partner">nadzor</Odznaka> ustawiona przez nadzór techniczny.</p>
      <div className="mt-4">
        <Tabela naglowki={["Współczynnik", "Opis", "Wartość", "Źródło", ""]}>
          {wiersze.map(([klucz, w]) => (
            <tr key={klucz}>
              <td className="px-4 py-3 font-mono text-xs">{klucz}</td>
              <td className="px-4 py-3">{w.opis}</td>
              <td className="px-4 py-3 text-xs">{pokaz(w.wartosc)}</td>
              <td className="px-4 py-3"><Odznaka rodzaj={rodzaj[w.zrodlo as Zrodlo]}>{w.zrodlo}</Odznaka></td>
              <td className="px-4 py-3"><PrzyciskDemo drugi>Edytuj</PrzyciskDemo></td>
            </tr>
          ))}
        </Tabela>
      </div>
      <Sekcja tytul="Przypadki kalibracyjne z montaży" opis="Zapotrzebowanie z doboru kontra rzeczywista moc dobrana na montażu. Dane pojawią się po pierwszych montażach.">
        <Tabela naglowki={["Zapytanie", "Metraż", "Rok budowy", "Zapotrzebowanie z doboru", "Moc zamontowana", "Różnica"]}>
          <tr><td colSpan={6} className="px-4 py-6 text-pomocniczy">Brak przypadków kalibracyjnych.</td></tr>
        </Tabela>
      </Sekcja>
    </>
  );
}
