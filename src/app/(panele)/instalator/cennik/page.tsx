import { TytulPanelu } from "@/components/panel/Powloka";
import { Demo } from "@/components/ui/Odznaka";
import { FormularzDemo } from "@/components/panel/instalator/FormularzDemo";
import { pobierzSesje } from "@/lib/sesja";
import { instalator } from "@/lib/demo/operacje";
import { pozycjePrac, stawkiInstalatorow } from "@/lib/demo/cenniki";
import { stawka } from "@/lib/wycena";
import { kwota } from "@/lib/format";
import Link from "next/link";

const zakresy = [["ogolnie", "Ogólnie"], ["wojewodztwo", "Województwo"], ["powiat", "Powiat"]] as const;

export default async function CennikInstalatora({ searchParams }: { searchParams: Promise<{ zakres?: string }> }) {
  const { zakres: z } = await searchParams;
  const zakres = zakresy.find(([k]) => k === z)?.[0] ?? "ogolnie";
  const sesja = await pobierzSesje();
  const id = sesja?.instalatorId ?? "i1";
  const firma = instalator(id);
  const wlasne = stawkiInstalatorow.filter((s) => s.instalatorId === id);

  // Cele porównania: lista (woj, powiat) zależnie od zakresu.
  const cele: { etykieta: string; woj: string; powiat: string }[] =
    zakres === "ogolnie" ? [{ etykieta: "Ogólnie (cały obszar)", woj: firma?.wojewodztwa[0] ?? "", powiat: "" }]
    : zakres === "wojewodztwo" ? (firma?.wojewodztwa ?? []).map((w) => ({ etykieta: `Województwo ${w}`, woj: w, powiat: "" }))
    : (firma?.powiaty ?? []).map((p) => ({ etykieta: `Powiat ${p}`, woj: firma?.wojewodztwa[0] ?? "", powiat: p }));

  const wlasna = (poz: string, c: { woj: string; powiat: string }) =>
    wlasne.find((s) => s.pozycja === poz && (zakres === "ogolnie" ? !s.zakres.woj : zakres === "wojewodztwo" ? s.zakres.woj === c.woj && !s.zakres.powiat : s.zakres.powiat === c.powiat))?.kwota ?? null;

  return (
    <>
      <TytulPanelu tytul="Mój cennik prac" opis="Własne stawki za prace montażowe używane w kalkulatorze." akcje={<Demo />} />
      <nav aria-label="Zakres cennika" className="mb-6 flex flex-wrap gap-2">
        {zakresy.map(([k, e]) => (
          <Link key={k} href={`/instalator/cennik?zakres=${k}`} aria-current={k === zakres ? "page" : undefined}
            className={`rounded-full border px-4 py-2 text-sm font-semibold ${k === zakres ? "border-granat bg-granat text-biel" : "border-popiol bg-white text-granat"}`}>{e}</Link>
        ))}
      </nav>

      <div className="karta mb-6 p-5 text-sm">
        <h2 className="mb-2 text-lg">Kolejność użycia cenników w kalkulatorze</h2>
        <ol className="list-decimal space-y-1 pl-5">
          <li>Twoja stawka dla powiatu</li><li>Twoja stawka dla województwa</li><li>Twoja stawka ogólna</li>
          <li>Cennik regionalny Piecomatu (powiat, potem województwo)</li><li>Brak cennika: „wycena po kontakcie”</li>
        </ol>
      </div>

      {cele.length === 0 && <p className="karta p-5 text-pomocniczy">Brak zdefiniowanych obszarów dla tego zakresu.</p>}
      {cele.map((c) => (
        <FormularzDemo key={c.etykieta} przycisk="Zapisz stawki" className="mb-8">
          <h2 className="mb-2 text-lg">{c.etykieta}</h2>
          <div className="karta relative overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-ramka bg-biel/60 text-xs tracking-wide text-pomocniczy uppercase">
                <tr><th className="px-4 py-3">Pozycja</th><th className="px-4 py-3">Jedn.</th><th className="px-4 py-3">Moja stawka (zł brutto)</th><th className="px-4 py-3">Cennik regionalny</th><th className="px-4 py-3">Odchylenie</th></tr>
              </thead>
              <tbody className="divide-y divide-ramka">
                {pozycjePrac.map((p) => {
                  const moja = wlasna(p.klucz, c);
                  const reg = stawka(p.klucz, c.woj, c.powiat);
                  const odch = moja != null && reg.kwota ? Math.round(((moja - reg.kwota) / reg.kwota) * 100) : null;
                  return (
                    <tr key={p.klucz}>
                      <td className="px-4 py-3 font-semibold">{p.nazwa}</td>
                      <td className="px-4 py-3">{p.jednostka}</td>
                      <td className="px-4 py-3"><input type="number" min={0} defaultValue={moja ?? undefined} aria-label={`Stawka: ${p.nazwa}`} className="pole !min-h-10 w-32" placeholder="brak" /></td>
                      <td className="px-4 py-3">{kwota(reg.kwota, "brak danych")}<span className="block text-xs text-pomocniczy">{reg.czyj}</span></td>
                      <td className={`px-4 py-3 font-semibold ${odch == null ? "text-pomocniczy" : odch > 0 ? "text-red-700" : odch < 0 ? "text-dotacja" : ""}`}>{odch == null ? "—" : `${odch > 0 ? "+" : ""}${odch}%`}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </FormularzDemo>
      ))}
    </>
  );
}
