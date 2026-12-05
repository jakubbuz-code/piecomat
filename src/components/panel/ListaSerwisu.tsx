import Link from "next/link";
import { Tabela } from "@/components/panel/Powloka";
import { Odznaka } from "@/components/ui/Odznaka";
import { FormularzAkcji } from "@/components/panel/FormularzAkcji";
import { data } from "@/lib/format";
import { ETYKIETY_SERWISU } from "@/lib/przeglady/reguly";
import type { StatusSerwisu } from "@/generated/prisma/enums";

type Stan = { ok?: string; blad?: string } | undefined;
export interface WierszSerwisu {
  id: string; status: StatusSerwisu; terminPrzegladu: Date; umowiono: Date | null; notatka: string | null; utworzono: Date;
  firma?: string; instalacja: { urzadzenie: string; zapytanie: { numer: string; imie: string; telefon: string; zanonimizowano: Date | null } };
}

/** Zapytania serwisowe (powstałe po potwierdzeniu klienta) z formularzem statusu – wspólne dla instalatora i nadzoru. */
export function ListaSerwisu({ lista, akcja, linkZapytania }: { lista: WierszSerwisu[]; akcja: (id: string) => (s: Stan, f: FormData) => Promise<Stan>; linkZapytania?: (numer: string) => string }) {
  return (
    <Tabela naglowki={["Zapytanie", "Urządzenie", "Klient", "Termin wg interwału", "Status"]}>
      {lista.length === 0 && <tr><td colSpan={5} className="px-4 py-6 text-pomocniczy">Brak zapytań serwisowych. Powstają dopiero, gdy klient potwierdzi chęć umówienia przeglądu.</td></tr>}
      {lista.map((s) => {
        const z = s.instalacja.zapytanie;
        return (
          <tr key={s.id} className="align-top">
            <td className="px-4 py-3 font-semibold">{linkZapytania ? <Link className="link" href={linkZapytania(z.numer)}>{z.numer}</Link> : z.numer}{s.firma && <span className="block text-xs font-normal text-pomocniczy">{s.firma}</span>}</td>
            <td className="px-4 py-3">{s.instalacja.urzadzenie}</td>
            <td className="px-4 py-3">{z.zanonimizowano ? "dane usunięte" : <>{z.imie}<span className="block">{z.telefon.replace(/(\d{3})(\d{3})(\d{3})/, "$1 $2 $3")}</span></>}</td>
            <td className="px-4 py-3 whitespace-nowrap">{data(s.terminPrzegladu)}<span className="block text-xs text-pomocniczy">zgłoszono {data(s.utworzono)}</span></td>
            <td className="px-4 py-3">
              <Odznaka rodzaj={s.status === "WYKONANE" ? "ok" : s.status === "ANULOWANE" ? "blad" : "weryfikacja"}>{ETYKIETY_SERWISU[s.status]}</Odznaka>
              {s.umowiono && <span className="ml-2 text-xs">wizyta {data(s.umowiono)}</span>}
              <FormularzAkcji akcja={akcja(s.id)} przycisk="Zapisz" drugi className="mt-2 grid gap-2 sm:grid-cols-[auto_auto] [&>button]:px-3 [&>button]:py-1 [&>button]:text-xs">
                <select name="status" className="pole" defaultValue={s.status} aria-label="Status">{Object.entries(ETYKIETY_SERWISU).map(([k, e]) => <option key={k} value={k}>{e}</option>)}</select>
                <input name="umowiono" type="date" className="pole" defaultValue={s.umowiono?.toISOString().slice(0, 10) ?? ""} aria-label="Data wizyty" />
                <input name="notatka" className="pole sm:col-span-2" maxLength={1000} defaultValue={s.notatka ?? ""} placeholder="Notatka" aria-label="Notatka" />
              </FormularzAkcji>
            </td>
          </tr>
        );
      })}
    </Tabela>
  );
}
