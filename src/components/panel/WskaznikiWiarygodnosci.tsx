import { Tabela } from "@/components/panel/Powloka";
import type { Wskazniki } from "@/lib/centralka/wskazniki";

const p = (v: number | null) => (v == null ? "—" : `${v}%`);
const l = (v: number | null, j = "") => (v == null ? "—" : `${String(v).replace(".", ",")}${j}`);

/** Kafelki wskaźników jednej firmy (panel instalatora – „Twoje wskaźniki”). */
export function KafelkiWskaznikow({ w }: { w: Wskazniki | undefined }) {
  const k = [
    ["Umówione spotkania", p(w?.odsetekSpotkan ?? null), `${w?.spotkania ?? 0} z ${w?.zakonczone ?? 0} zakończonych`],
    ["Kontakt stracony", p(w?.odsetekStraconych ?? null), `${w?.straconych ?? 0} · wygasłe: ${w?.wygaslych ?? 0}`],
    ["Do pierwszej próby", l(w?.sredniCzasDoPierwszejProbyMin ?? null, " min"), "średnio od przydziału"],
    ["Próby na zapytanie", l(w?.sredniaProb ?? null), "średnio"],
    ["Potwierdzone wizyty", p(w?.odsetekPotwierdzen ?? null), `tak: ${w?.wizytyPotwierdzone ?? 0} · nie: ${w?.wizytyZaprzeczone ?? 0}`],
    ["Sprzeczności", String(w?.sprzecznosci ?? 0), "stwierdzone przez nadzór"],
    ["Spotkania potwierdzone", p(w?.odsetekPotwierdzonychSpotkan ?? null), `${w?.spotkaniaPotwierdzone ?? 0} z ${w?.spotkaniaZOdpowiedzia ?? 0} odpowiedzi klientów`],
    ["Spory klientów", String(w?.spory ?? 0), `podejrzenia obejścia: ${w?.podejrzeniaObejscia ?? 0}`],
  ];
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {k.map(([t, v, o]) => (
        <li key={t} className="karta p-3">
          <p className="text-xs text-pomocniczy">{t}</p>
          <p className="text-xl font-bold tabular-nums">{v}</p>
          <p className="text-xs text-pomocniczy">{o}</p>
        </li>
      ))}
    </ul>
  );
}

/** Tabela wskaźników wszystkich firm (panel nadzoru). */
export function TabelaWskaznikow({ lista, nazwa }: { lista: Wskazniki[]; nazwa: Map<string, string> }) {
  return (
    <Tabela naglowki={["Firma", "Zakończone", "Umówione", "Stracone", "Wygasłe", "Do 1. próby", "Śr. prób", "Wizyty tak/nie", "Sprzeczności", "Spotkania potwierdzone", "Spory", "Podejrz. obejścia"]}>
      {lista.length === 0 && <tr><td colSpan={12} className="px-4 py-6 text-pomocniczy">Brak danych.</td></tr>}
      {lista.map((w) => (
        <tr key={w.instalatorId}>
          <td className="px-4 py-3">{nazwa.get(w.instalatorId) ?? w.instalatorId}</td>
          <td className="px-4 py-3">{w.zakonczone}</td>
          <td className="px-4 py-3">{w.spotkania} ({p(w.odsetekSpotkan)})</td>
          <td className="px-4 py-3">{w.straconych} ({p(w.odsetekStraconych)})</td>
          <td className="px-4 py-3">{w.wygaslych}</td>
          <td className="px-4 py-3">{l(w.sredniCzasDoPierwszejProbyMin, " min")}</td>
          <td className="px-4 py-3">{l(w.sredniaProb)}</td>
          <td className="px-4 py-3">{w.wizytyPotwierdzone}/{w.wizytyZaprzeczone}{w.odsetekPotwierdzen != null ? ` (${w.odsetekPotwierdzen}%)` : ""}</td>
          <td className={`px-4 py-3 ${w.sprzecznosci ? "font-semibold text-red-700" : ""}`}>{w.sprzecznosci}</td>
          <td className="px-4 py-3">{w.spotkaniaPotwierdzone}/{w.spotkaniaZOdpowiedzia}{w.odsetekPotwierdzonychSpotkan != null ? ` (${w.odsetekPotwierdzonychSpotkan}%)` : ""}</td>
          <td className={`px-4 py-3 ${w.spory ? "font-semibold text-red-700" : ""}`}>{w.spory}</td>
          <td className={`px-4 py-3 ${w.podejrzeniaObejscia ? "font-semibold text-red-700" : ""}`}>{w.podejrzeniaObejscia}</td>
        </tr>
      ))}
    </Tabela>
  );
}
