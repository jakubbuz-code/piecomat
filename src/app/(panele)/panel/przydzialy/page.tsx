import Link from "next/link";
import { etykietaKategorii } from "@/lib/etykiety";
import { Demo } from "@/components/ui/Odznaka";
import { Tabela, TytulPanelu } from "@/components/panel/Powloka";
import { KomunikatDemo, OdznakaStatusu, Sekcja } from "@/components/panel/nadzor/Wspolne";
import { Odznaka } from "@/components/ui/Odznaka";
import { bazaDostepna, db } from "@/lib/db";
import { ulozKolejke } from "@/lib/przydzialy/kolejka";
import { dataGodzina } from "@/lib/format";
import { DodajPrzydzial, Kolejnosc, PrzydzielRecznie, Usun } from "./Formularze";

export const dynamic = "force-dynamic";
import { instalator, przydzialy, zapytania } from "@/lib/demo/operacje";
import { kategoria } from "@/lib/demo/katalog";

function PrzydzialyDemo() {
  const kolejka = zapytania.filter((z) => z.status === "do_recznego_przydzialu");
  return (
    <>
      <TytulPanelu tytul="Przydziały" opis="Przydział województwo / powiat do instalatora z kolejnością." akcje={<Demo />} />
      <KomunikatDemo />
      <p className="mt-3 text-sm font-semibold">Powiat nadpisuje województwo: jeśli dla powiatu jest przydział, jest sprawdzany przed przydziałem na całe województwo.</p>
      <div className="mt-4">
        <Tabela naglowki={["Województwo", "Powiat", "Kolejność", "Instalator", "Status instalatora"]}>
          {przydzialy.map((p) => {
            const i = instalator(p.instalatorId);
            return (
              <tr key={p.id}>
                <td className="px-4 py-3">{p.woj}</td>
                <td className="px-4 py-3">{p.powiat ?? "całe województwo"}</td>
                <td className="px-4 py-3">{p.kolejnosc}</td>
                <td className="px-4 py-3">{i ? <Link className="link" href={`/panel/instalatorzy/${i.id}`}>{i.nazwa}</Link> : "—"}</td>
                <td className="px-4 py-3">{i ? (i.wstrzymany ? "wstrzymany" : i.aktywny ? "aktywny" : "do aktywacji") : "—"}</td>
              </tr>
            );
          })}
        </Tabela>
      </div>
      <Sekcja tytul={`Kolejka do ręcznego przydziału (${kolejka.length})`}>
        <Tabela naglowki={["Numer", "Status", "Region", "Kategoria", ""]}>
          {kolejka.length === 0 && <tr><td colSpan={5} className="px-4 py-6 text-pomocniczy">Kolejka jest pusta.</td></tr>}
          {kolejka.map((z) => (
            <tr key={z.id}>
              <td className="px-4 py-3">{z.numer}</td>
              <td className="px-4 py-3"><OdznakaStatusu status={z.status} /></td>
              <td className="px-4 py-3">{z.wojewodztwo}, {z.powiat}</td>
              <td className="px-4 py-3">{kategoria(z.kategoria)?.nazwa ?? z.kategoria}</td>
              <td className="px-4 py-3"><Link className="link" href={`/panel/zapytania/${z.id}`}>Przydziel</Link></td>
            </tr>
          ))}
        </Tabela>
      </Sekcja>
    </>
  );
}

export default async function Przydzialy() {
  if (!bazaDostepna()) return <PrzydzialyDemo />;
  const [przydzialy, firmy, wojewodztwa, kolejka] = await Promise.all([
    db().przydzial.findMany({ include: { wojewodztwo: true, instalator: true } }),
    db().instalator.findMany({ orderBy: { nazwa: "asc" } }),
    db().wojewodztwo.findMany({ orderBy: { nazwa: "asc" } }),
    db().zapytanie.findMany({ where: { status: "DO_RECZNEGO_PRZYDZIALU" }, orderBy: { utworzono: "asc" }, include: { przydzialy: true } }),
  ]);
  const posortowane = [...przydzialy].sort((a, b) => a.wojewodztwo.nazwa.localeCompare(b.wojewodztwo.nazwa, "pl") || (a.powiatId ?? "").localeCompare(b.powiatId ?? "", "pl") || a.kolejnosc - b.kolejnosc);
  const aktywne = firmy.filter((f) => f.aktywny && !f.wstrzymany).map((f) => ({ id: f.id, nazwa: f.nazwa }));
  const wpisy = przydzialy.map((p) => ({ instalatorId: p.instalatorId, woj: p.wojewodztwo.nazwa, powiat: p.powiatId, kolejnosc: p.kolejnosc }));
  return (
    <>
      <TytulPanelu tytul="Przydziały" opis="Które firmy dostają zapytania z danego regionu i w jakiej kolejności." />
      <p className="mb-4 text-sm">Powiat ma pierwszeństwo przed województwem. Po odrzuceniu albo wygaśnięciu zapytanie idzie do kolejnej firmy z listy. Nieaktywne i wstrzymane firmy oraz firmy bez danej kategorii są pomijane.</p>
      <DodajPrzydzial firmy={firmy.map((f) => ({ id: f.id, nazwa: f.nazwa }))} wojewodztwa={wojewodztwa.map((w) => ({ id: w.id, nazwa: w.nazwa }))} />
      <div className="mt-4">
        <Tabela naglowki={["Województwo", "Powiat", "Kolejność", "Firma", "Status firmy", ""]}>
          {posortowane.length === 0 && <tr><td colSpan={6} className="px-4 py-6 text-pomocniczy">Brak przydziałów – wszystkie zapytania trafią do kolejki ręcznej.</td></tr>}
          {posortowane.map((p) => (
            <tr key={p.id}>
              <td className="px-4 py-3">{p.wojewodztwo.nazwa}</td>
              <td className="px-4 py-3">{p.powiatId ?? "całe województwo"}</td>
              <td className="px-4 py-3"><Kolejnosc id={p.id} wartosc={p.kolejnosc} /></td>
              <td className="px-4 py-3 font-semibold">{p.instalator.nazwa}</td>
              <td className="px-4 py-3"><Odznaka rodzaj={p.instalator.wstrzymany ? "blad" : p.instalator.aktywny ? "ok" : "weryfikacja"}>{p.instalator.wstrzymany ? "wstrzymana" : p.instalator.aktywny ? "aktywna" : "do aktywacji"}</Odznaka></td>
              <td className="px-4 py-3"><Usun id={p.id} /></td>
            </tr>
          ))}
        </Tabela>
      </div>
      <Sekcja tytul={`Kolejka do ręcznego przydziału (${kolejka.length})`}>
        <Tabela naglowki={["Numer", "Data", "Region", "Kategoria", "Poprzednio", "Przydziel"]}>
          {kolejka.length === 0 && <tr><td colSpan={6} className="px-4 py-6 text-pomocniczy">Kolejka jest pusta.</td></tr>}
          {kolejka.map((z) => {
            const sug = z.wojewodztwo ? ulozKolejke(wpisy, firmy, z.wojewodztwo, z.powiat, z.kategoria) : [];
            const byli = [...new Set(z.przydzialy.map((p) => firmy.find((f) => f.id === p.instalatorId)?.nazwa ?? p.instalatorId))];
            return (
              <tr key={z.id}>
                <td className="px-4 py-3 font-semibold"><Link className="link" href={`/panel/zapytania/${z.numer}`}>{z.numer}</Link></td>
                <td className="px-4 py-3 whitespace-nowrap">{dataGodzina(z.utworzono)}</td>
                <td className="px-4 py-3">{z.wojewodztwo ?? "—"}{z.powiat ? `, ${z.powiat}` : ""}</td>
                <td className="px-4 py-3">{etykietaKategorii(z.kategoria, "—")}</td>
                <td className="px-4 py-3 text-pomocniczy">{byli.join(", ") || "—"}</td>
                <td className="px-4 py-3"><PrzydzielRecznie numer={z.numer} firmy={aktywne} sugerowane={sug.filter((id) => !z.przydzialy.some((p) => p.instalatorId === id))} /></td>
              </tr>
            );
          })}
        </Tabela>
      </Sekcja>
    </>
  );
}
