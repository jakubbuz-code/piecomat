import Link from "next/link";
import { Demo, Odznaka } from "@/components/ui/Odznaka";
import { Tabela, TytulPanelu } from "@/components/panel/Powloka";
import { KomunikatDemo, OdznakaInstalatora, dniDo, wygasa30 } from "@/components/panel/nadzor/Wspolne";
import { instalatorzy } from "@/lib/demo/operacje";
import { data } from "@/lib/format";
import { bazaDostepna } from "@/lib/db";
import { InstalatorzyZBazy } from "@/components/panel/nadzor/InstalatorzyZBazy";

export const dynamic = "force-dynamic";

const odbior = { webhook: "webhook", crm: "CRM", email: "e-mail" } as const;

export default async function Instalatorzy() {
  if (bazaDostepna()) return <InstalatorzyZBazy />;
  return (
    <>
      <TytulPanelu tytul="Instalatorzy" opis={`${instalatorzy.length} firm. Ostrzeżenie o certyfikacie: ważny krócej niż 30 dni od 5 grudnia 2026.`} akcje={<Demo />} />
      <KomunikatDemo />
      <div className="mt-4">
        <Tabela naglowki={["Firma", "Miasto", "Status", "Certyfikaty", "Odbiór", "Średni czas reakcji"]}>
          {instalatorzy.map((i) => (
            <tr key={i.id}>
              <td className="px-4 py-3"><Link className="link" href={`/panel/instalatorzy/${i.id}`}>{i.nazwa}</Link></td>
              <td className="px-4 py-3">{i.miasto}</td>
              <td className="px-4 py-3"><OdznakaInstalatora i={i} /></td>
              <td className="px-4 py-3">
                {i.certyfikaty.length === 0 ? "brak" : i.certyfikaty.map((c) => (
                  <div key={c.nazwa} className="text-xs">{c.nazwa}: {data(c.wazneDo)} {dniDo(c.wazneDo) <= 30 && <Odznaka rodzaj="blad">wygasa za {dniDo(c.wazneDo)} dni</Odznaka>}</div>
                ))}
                {wygasa30(i).length > 0 && <span className="sr-only">Uwaga: certyfikat wygasa</span>}
              </td>
              <td className="px-4 py-3">{odbior[i.odbior]}</td>
              <td className="px-4 py-3">{i.sredniCzasReakcjiMin == null ? "brak danych" : `${i.sredniCzasReakcjiMin} min`}</td>
            </tr>
          ))}
        </Tabela>
      </div>
    </>
  );
}
