import Link from "next/link";
import { Tabela } from "@/components/panel/Powloka";
import { FormularzAkcji } from "@/components/panel/portfel/FormularzAkcji";
import { Demo, Odznaka } from "@/components/ui/Odznaka";
import { dataGodzina } from "@/lib/format";
import { ETYKIETY_ODPOWIEDZI, stanPotwierdzenia } from "@/lib/centralka/potwierdzenie";
import { rozpatrzPotwierdzenieAkcja } from "@/app/(panele)/panel/centralka/akcje";

export interface PotwierdzenieWiersz {
  id: string; rodzaj: string; wyslano: Date; wygasa: Date; odpowiedz: string | null; odpowiedziano: Date | null;
  spor: boolean; podejrzenieObejscia: boolean; oplataWstrzymana: boolean; rozpatrzono: Date | null; rozpatrzyl: string | null;
  smsWyslano: boolean; emailWyslano: boolean; demo: boolean; numer?: string; firma?: string;
}

const RODZAJ: Record<string, string> = { spotkanie: "po „spotkanie umówione”", stracony: "po „kontakt stracony”" };

/** Odznaki stanu potwierdzenia klienta (spór, podejrzenie obejścia, wstrzymana opłata). */
export function OdznakiPotwierdzenia({ p, teraz }: { p: PotwierdzenieWiersz; teraz: Date }) {
  const stan = stanPotwierdzenia(p, teraz);
  return (
    <span className="inline-flex flex-wrap gap-1">
      {stan === "odpowiedziano" ? <Odznaka rodzaj={p.spor || p.podejrzenieObejscia ? "blad" : "ok"}>{ETYKIETY_ODPOWIEDZI[p.odpowiedz ?? ""] ?? p.odpowiedz}</Odznaka>
        : <Odznaka rodzaj="neutralna">{stan === "wygaslo" ? "brak odpowiedzi (link wygasł)" : "czeka na odpowiedź"}</Odznaka>}
      {p.spor && <Odznaka rodzaj="blad">spór</Odznaka>}
      {p.podejrzenieObejscia && <Odznaka rodzaj="blad">podejrzenie obejścia</Odznaka>}
      {p.oplataWstrzymana && <Odznaka rodzaj="weryfikacja">opłata wstrzymana</Odznaka>}
      {p.rozpatrzono && <Odznaka rodzaj="neutralna">rozpatrzone</Odznaka>}
      {p.demo && <Demo />}
    </span>
  );
}

/** Tabela potwierdzeń klienta z formularzem rozpatrzenia zgłoszeń (panel nadzoru). */
export function TabelaPotwierdzen({ lista, teraz, zZapytaniem = true }: { lista: PotwierdzenieWiersz[]; teraz: Date; zZapytaniem?: boolean }) {
  return (
    <Tabela naglowki={[...(zZapytaniem ? ["Zapytanie", "Firma"] : []), "Pytanie", "Wysłano", "Odpowiedź klienta", "Rozpatrzenie"]}>
      {lista.length === 0 && <tr><td colSpan={zZapytaniem ? 6 : 4} className="px-4 py-6 text-pomocniczy">Brak.</td></tr>}
      {lista.map((p) => (
        <tr key={p.id}>
          {zZapytaniem && <td className="px-4 py-3">{p.numer ? <Link className="link" href={`/panel/zapytania/${p.numer}`}>{p.numer}</Link> : "—"}</td>}
          {zZapytaniem && <td className="px-4 py-3">{p.firma ?? "—"}</td>}
          <td className="px-4 py-3">{RODZAJ[p.rodzaj] ?? p.rodzaj}</td>
          <td className="px-4 py-3 text-xs whitespace-nowrap">{dataGodzina(p.wyslano)}<span className="block text-pomocniczy">SMS: {p.smsWyslano ? "tak" : "nie"} · e-mail: {p.emailWyslano ? "tak" : "nie"}</span></td>
          <td className="px-4 py-3"><OdznakiPotwierdzenia p={p} teraz={teraz} />{p.odpowiedziano && <span className="block text-xs text-pomocniczy">{dataGodzina(p.odpowiedziano)}</span>}</td>
          <td className="px-4 py-3 text-xs">
            {p.rozpatrzono ? `${p.rozpatrzyl ?? ""}, ${dataGodzina(p.rozpatrzono)}`
              : p.spor || p.podejrzenieObejscia ? (
                <details>
                  <summary className="cursor-pointer font-semibold">Rozpatrz</summary>
                  <FormularzAkcji akcja={rozpatrzPotwierdzenieAkcja.bind(null, p.id)} przycisk="Zamknij zgłoszenie" className="mt-2 space-y-2">
                    <label className="etykieta" htmlFor={`rz-${p.id}`}>Uzasadnienie (np. wynik rozmowy z firmą i klientem)</label>
                    <textarea id={`rz-${p.id}`} name="uzasadnienie" required minLength={5} maxLength={2000} className="pole min-h-16" />
                  </FormularzAkcji>
                </details>
              ) : "—"}
          </td>
        </tr>
      ))}
    </Tabela>
  );
}
