import Link from "next/link";
import { bazaDostepna, db } from "@/lib/db";
import { Tabela } from "@/components/panel/Powloka";
import { Odznaka } from "@/components/ui/Odznaka";
import { dataGodzina } from "@/lib/format";

const kolor = { DOSTARCZONE: "ok", MAIL_AWARYJNY: "blad", BLAD: "blad", PONAWIANE: "weryfikacja", W_KOLEJCE: "neutralna" } as const;

/** Zapytania zapisane w bazie (prawdziwy zapis z formularza) z logiem dostarczeń. */
export async function ZapytaniaZBazy() {
  if (!bazaDostepna()) return null;
  const lista = await db().zapytanie.findMany({ take: 20, orderBy: { utworzono: "desc" }, include: { dostarczenia: true, instalator: true } });
  return (
    <section className="mb-8">
      <h2 className="mb-3 text-lg">Zapisane w bazie ({lista.length})</h2>
      <Tabela naglowki={["Numer", "Data", "Status", "Region", "Instalator", "Dostarczenia"]}>
        {lista.length === 0 && <tr><td colSpan={6} className="px-4 py-6 text-pomocniczy">Brak zapytań. Wyślij formularz na stronie /zapytanie.</td></tr>}
        {lista.map((z) => (
          <tr key={z.id}>
            <td className="px-4 py-3 font-semibold"><Link className="link" href={`/panel/zapytania/${z.numer}`}>{z.numer}</Link></td>
            <td className="px-4 py-3 whitespace-nowrap">{dataGodzina(z.utworzono)}</td>
            <td className="px-4 py-3"><Odznaka>{z.status.toLowerCase().replaceAll("_", " ")}</Odznaka></td>
            <td className="px-4 py-3">{z.wojewodztwo ?? "—"}, {z.powiat ?? "—"}</td>
            <td className="px-4 py-3">{z.instalator?.nazwa ?? "kolejka ręczna"}</td>
            <td className="px-4 py-3">
              <ul className="space-y-1">
                {z.dostarczenia.map((d) => (
                  <li key={d.id} className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold">{d.kanal}</span>
                    <Odznaka rodzaj={kolor[d.status]}>{d.status.toLowerCase().replaceAll("_", " ")}</Odznaka>
                    <span className="text-pomocniczy">próby: {d.proby}{d.czasMs != null ? ` · ${d.czasMs} ms` : ""}</span>
                  </li>
                ))}
              </ul>
            </td>
          </tr>
        ))}
      </Tabela>
    </section>
  );
}
