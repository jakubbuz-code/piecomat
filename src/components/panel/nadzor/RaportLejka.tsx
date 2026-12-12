import { bazaDostepna } from "@/lib/db";
import { Tabela } from "@/components/panel/Powloka";
import { raportLejka } from "@/lib/sciezka/lejek";
import { liczbyLejka, zapytaniaWgKanalu } from "@/lib/sciezka/serwer";

type Zakres = { odS: string; doS: string; od: Date; doWyl: Date };

const ETYKIETY_KANALOW: Record<string, string> = {
  bezposrednie: "Wejście bezpośrednie", wyszukiwarka: "Wyszukiwarka (bezpłatnie)", platne: "Reklama płatna", spolecznosci: "Media społecznościowe",
  email: "E-mail / newsletter", kampania: "Kampania (utm)", odeslanie: "Odesłanie z innej strony", wewnetrzne: "Wewnętrzne", nieznany: "Brak danych (bez JS lub sprzed 12.12)",
};

const procent = (v: number | null) => (v == null ? "—" : `${v.toLocaleString("pl-PL")}%`);

/**
 * Lejek strony (12.12): zdarzenia z funkcji `zdarzenie()` i serwera – liczba zdarzeń i unikalnych przebiegów
 * (losowy identyfikator karty przeglądarki, bez ciasteczek i danych osobowych) oraz zapytania wg kanału pierwszego dotyku.
 */
export async function RaportLejka({ zakres }: { zakres: Zakres }) {
  if (!bazaDostepna()) return null;
  const [wiersze, kanaly] = await Promise.all([liczbyLejka(zakres.od, zakres.doWyl), zapytaniaWgKanalu(zakres.od, zakres.doWyl)]);
  const r = raportLejka(wiersze);
  return (
    <section className="mb-10">
      <h2 className="text-xl">Lejek strony ({zakres.odS} – {zakres.doS})</h2>
      <div className="mt-4 grid gap-4 lg:grid-cols-[3fr_2fr] [&>*]:min-w-0">
        <div>
          <Tabela naglowki={["Etap", "Zdarzenia", "Przebiegi", "% startu przewodnika"]}>
            {r.length === 0 && <tr><td colSpan={4} className="px-4 py-6 text-pomocniczy">Brak zdarzeń w tym okresie.</td></tr>}
            {r.map((w) => (
              <tr key={`${w.etap}-${w.krok ?? ""}`}>
                <td className="px-4 py-3">{w.nazwa}</td>
                <td className="px-4 py-3 tabular-nums">{w.zdarzenia}</td>
                <td className="px-4 py-3 tabular-nums">{w.przebiegi}</td>
                <td className="px-4 py-3 tabular-nums">{procent(w.procentStartu)}</td>
              </tr>
            ))}
          </Tabela>
          <p className="mt-2 text-xs text-pomocniczy">Przebieg = jedna karta przeglądarki (losowy identyfikator, bez ciasteczek; po przeładowaniu bez zgody statystycznej liczy się jako nowy). Zdarzenia bez identyfikatora liczone są pojedynczo.</p>
        </div>
        <div>
          <Tabela naglowki={["Źródło (pierwszy dotyk)", "Zapytania", "Przyjęte"]}>
            {kanaly.length === 0 && <tr><td colSpan={3} className="px-4 py-6 text-pomocniczy">Brak zapytań w tym okresie.</td></tr>}
            {kanaly.map((k) => (
              <tr key={k.kanal}>
                <td className="px-4 py-3">{ETYKIETY_KANALOW[k.kanal] ?? k.kanal}</td>
                <td className="px-4 py-3 tabular-nums">{k.zapytania}</td>
                <td className="px-4 py-3 tabular-nums">{k.przyjete}</td>
              </tr>
            ))}
          </Tabela>
        </div>
      </div>
    </section>
  );
}
