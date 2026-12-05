import { Demo } from "@/components/ui/Odznaka";
import { Tabela, TytulPanelu } from "@/components/panel/Powloka";
import { KomunikatDemo, SwiatloLicencji } from "@/components/panel/nadzor/Wspolne";
import { produkty } from "@/lib/demo/katalog";
import { schematyDoDoboru } from "@/lib/silnik/serwer";
import type { Licencja } from "@/lib/typy";

const waga: Record<Licencja, number> = { zielony: 0, zolty: 1, czerwony: 2 };
const najgorsza = (l: Licencja[]): Licencja => (l.length === 0 ? "czerwony" : l.reduce((a, b) => (waga[b] > waga[a] ? b : a)));

export const dynamic = "force-dynamic";

export default async function Producenci() {
  const regulySchematow = await schematyDoDoboru();
  const nazwy = [...new Set(produkty.map((p) => p.producent))];
  return (
    <>
      <TytulPanelu tytul="Producenci i licencje" opis="Status licencji: najgorszy status spośród zdjęć produktów (lub schematów). Brak licencji = czerwony." akcje={<Demo />} />
      <KomunikatDemo />
      <div className="mt-4">
        <Tabela naglowki={["Producent", "Produkty", "Licencja zdjęć", "Licencja schematów", "Schematy"]}>
          {nazwy.map((n) => {
            const pr = produkty.filter((p) => p.producent === n);
            const sch = regulySchematow.filter((r) => r.producent === n);
            return (
              <tr key={n}>
                <td className="px-4 py-3 font-semibold">{n} {pr.every((p) => p.demo) && <Demo />}</td>
                <td className="px-4 py-3">{pr.length}</td>
                <td className="px-4 py-3"><SwiatloLicencji licencja={najgorsza(pr.map((p) => p.licencjaZdjec))} /></td>
                <td className="px-4 py-3"><SwiatloLicencji licencja={najgorsza(sch.map((r) => r.zrodlo.licencja))} /></td>
                <td className="px-4 py-3">{sch.length}</td>
              </tr>
            );
          })}
        </Tabela>
      </div>
    </>
  );
}
