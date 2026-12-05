import { Demo, Odznaka } from "@/components/ui/Odznaka";
import { Tabela, TytulPanelu } from "@/components/panel/Powloka";
import { KomunikatDemo, Pigulki, Sekcja } from "@/components/panel/nadzor/Wspolne";
import { pozycjePrac, stawkiInstalatorow, stawkiRegionalne } from "@/lib/demo/cenniki";
import { instalator } from "@/lib/demo/operacje";
import { wojewodztwa } from "@/lib/demo/regiony";
import { kwota } from "@/lib/format";

const PROG_ODCHYLENIA = 20; // konfigurowalny próg w % (demo)

export default async function Cenniki({ searchParams }: { searchParams: Promise<{ woj?: string }> }) {
  const { woj } = await searchParams;
  const wybrane = wojewodztwa.find((w) => w.nazwa === woj)?.nazwa ?? "małopolskie";
  const regionalna = (poz: string, w: string) => stawkiRegionalne.find((s) => s.pozycja === poz && s.zakres.woj === w && !s.zakres.powiat)?.kwota ?? null;
  return (
    <>
      <TytulPanelu tytul="Cenniki prac" opis="Cennik regionalny: pozycje prac × województwo." akcje={<Demo />} />
      <KomunikatDemo>W wersji pokazowej zmiany nie są zapisywane. Stawki pokazowe są tylko dla województwa małopolskiego.</KomunikatDemo>
      <div className="mt-4"><Pigulki pozycje={wojewodztwa.map((w) => ({ href: `/panel/cenniki?woj=${w.nazwa}`, etykieta: w.nazwa, aktywna: w.nazwa === wybrane }))} /></div>
      <Tabela naglowki={["Pozycja", "Jednostka", `Stawka – ${wybrane}`, "Nadpisania powiatowe"]}>
        {pozycjePrac.map((p) => {
          const pow = stawkiRegionalne.filter((s) => s.pozycja === p.klucz && s.zakres.woj === wybrane && s.zakres.powiat);
          return (
            <tr key={p.klucz}>
              <td className="px-4 py-3">{p.nazwa}</td>
              <td className="px-4 py-3">{p.jednostka}</td>
              <td className="px-4 py-3">{regionalna(p.klucz, wybrane) == null ? "—" : kwota(regionalna(p.klucz, wybrane))}</td>
              <td className="px-4 py-3">{pow.length ? pow.map((s) => `${s.zakres.powiat}: ${kwota(s.kwota)}`).join(", ") : "—"}</td>
            </tr>
          );
        })}
      </Tabela>
      <Sekcja tytul="Stawki instalatorów" opis={`Odchylenie od stawki regionalnej. Flaga przy odchyleniu powyżej ${PROG_ODCHYLENIA}% (próg konfigurowalny).`}>
        <div className="mb-3 flex items-center gap-3"><label className="text-sm font-semibold" htmlFor="prog">Próg odchylenia (%)</label><input id="prog" type="number" className="pole w-28" defaultValue={PROG_ODCHYLENIA} /></div>
        <Tabela naglowki={["Instalator", "Pozycja", "Zakres", "Stawka", "Regionalna", "Odchylenie"]}>
          {stawkiInstalatorow.map((s, i) => {
            const woj2 = s.zakres.woj ?? "małopolskie";
            const reg = regionalna(s.pozycja, woj2);
            const odch = reg && s.kwota ? ((s.kwota - reg) / reg) * 100 : null;
            const flaga = odch != null && Math.abs(odch) > PROG_ODCHYLENIA;
            return (
              <tr key={i}>
                <td className="px-4 py-3">{instalator(s.instalatorId)?.nazwa ?? s.instalatorId}</td>
                <td className="px-4 py-3">{pozycjePrac.find((p) => p.klucz === s.pozycja)?.nazwa}</td>
                <td className="px-4 py-3">{s.zakres.powiat ? `powiat ${s.zakres.powiat}` : s.zakres.woj ?? "ogólna"}</td>
                <td className="px-4 py-3">{kwota(s.kwota)}</td>
                <td className="px-4 py-3">{reg == null ? "—" : kwota(reg)}</td>
                <td className="px-4 py-3">{odch == null ? "—" : `${odch > 0 ? "+" : ""}${odch.toFixed(0)}%`} {flaga && <Odznaka rodzaj="blad">odchylenie powyżej progu</Odznaka>}</td>
              </tr>
            );
          })}
        </Tabela>
      </Sekcja>
    </>
  );
}
