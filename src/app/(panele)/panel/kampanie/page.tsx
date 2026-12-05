import Link from "next/link";
import { Demo, Odznaka } from "@/components/ui/Odznaka";
import { Tabela, TytulPanelu } from "@/components/panel/Powloka";
import { KomunikatDemo, Sekcja } from "@/components/panel/nadzor/Wspolne";
import { FormularzAkcji } from "@/components/panel/portfel/FormularzAkcji";
import { bazaDostepna, db } from "@/lib/db";
import { wymagajRoli } from "@/lib/sesja";
import { dataGodzina } from "@/lib/format";
import { KLUCZ_REKLAM, scalFlage } from "@/lib/moduly/flagi";
import { LISTA_SLOTOW, SLOTY, type IdSlotu } from "@/lib/reklamy/sloty";
import { ETYKIETY_KAMPANII } from "@/lib/reklamy/przejscia";
import { zlote } from "@/lib/portfel/ustawienia";
import { dataPolska } from "@/lib/portfel/faktury";
import { przelaczModul } from "./akcje";

export const dynamic = "force-dynamic";

export default async function Kampanie() {
  await wymagajRoli("nadzor", "admin");
  const naglowek = <TytulPanelu tytul="Kampanie reklamowe" opis="Sloty reklamowe, kampanie i akceptacja nadzoru (15g). Reklamy nie wpływają na dobór, ranking, ocenę ani rekomendowanego instalatora." akcje={<div className="flex gap-2"><Link href="/panel/oferty" className="przycisk-drugi">Oferty dodatkowe</Link><Link href="/panel/kampanie/nowa" className="przycisk">Nowa kampania</Link></div>} />;
  if (!bazaDostepna()) return <>{naglowek}<KomunikatDemo>Kampanie wymagają bazy danych.</KomunikatDemo></>;
  const [flaga, lista, sumy] = await Promise.all([
    db().konfiguracja.findUnique({ where: { klucz: KLUCZ_REKLAM } }),
    db().kampaniaReklamowa.findMany({ orderBy: { utworzono: "desc" }, take: 200 }),
    db().statystykaKampanii.groupBy({ by: ["kampaniaId"], _sum: { wyswietlenia: true, klikniecia: true } }),
  ]);
  const wlaczony = scalFlage(flaga?.wartosc).wlaczony;
  const stat = new Map(sumy.map((s) => [s.kampaniaId, s._sum]));
  return (
    <>
      {naglowek}
      <Sekcja tytul="Moduł reklam" opis="Wyłączony moduł = żaden slot nic nie pokazuje. Pomiar wyświetleń i kliknięć działa tylko u osób, które zgodziły się na cookies statystyczne (zbiorcze liczniki dzienne, bez identyfikatorów). Liczniki są przybliżone (tylko z naszej strony, z limitem na adres IP); limit wyświetleń kampanii dotyczy wyświetleń zmierzonych po zgodzie na statystyki.">
        <FormularzAkcji akcja={przelaczModul.bind(null, KLUCZ_REKLAM)} przycisk="Zapisz" className="karta flex flex-wrap items-center gap-4 p-5">
          <label className="flex items-center gap-3 font-semibold"><input type="checkbox" name="wlaczony" defaultChecked={wlaczony} className="h-5 w-5" /> Reklamy włączone</label>
          {flaga?.zatwierdzil && <span className="text-xs text-pomocniczy">Ostatnia zmiana: {flaga.zatwierdzil}</span>}
        </FormularzAkcji>
      </Sekcja>
      <Sekcja tytul="Sloty reklamowe (zdefiniowane w kodzie)" opis="Slot bez aktywnej kampanii jest niewidoczny.">
        <Tabela naglowki={["Slot", "Gdzie", "Oznaczenie", "Rozmiar kreacji", "Stan"]}>
          {LISTA_SLOTOW.map((s) => (
            <tr key={s.id}>
              <td className="px-4 py-3"><span className="font-semibold">{s.nazwa}</span><span className="block font-mono text-xs text-pomocniczy">{s.id}</span></td>
              <td className="px-4 py-3">{s.gdzie}<span className="block text-xs text-pomocniczy">{s.zasady}</span></td>
              <td className="px-4 py-3">{s.oznaczenie}</td>
              <td className="px-4 py-3 whitespace-nowrap">{s.szerokosc}×{s.wysokosc} px</td>
              <td className="px-4 py-3">{s.osadzony ? <Odznaka rodzaj="ok">osadzony</Odznaka> : <Odznaka rodzaj="weryfikacja">do osadzenia</Odznaka>}</td>
            </tr>
          ))}
        </Tabela>
      </Sekcja>
      <Sekcja tytul={`Kampanie (${lista.length})`}>
        <Tabela naglowki={["Kampania", "Slot", "Okres", "Cena", "Wyświetlenia / kliknięcia", "Status"]}>
          {lista.length === 0 && <tr><td colSpan={6} className="px-4 py-6 text-pomocniczy">Brak kampanii.</td></tr>}
          {lista.map((k) => {
            const s = stat.get(k.id);
            return (
              <tr key={k.id}>
                <td className="px-4 py-3"><Link className="link font-semibold" href={`/panel/kampanie/${k.id}`}>{k.nazwa}</Link> {k.demo && <Demo />}<span className="block text-xs text-pomocniczy">{k.reklamodawca} · utworzono {dataGodzina(k.utworzono)}</span></td>
                <td className="px-4 py-3">{SLOTY[k.slot as IdSlotu]?.nazwa ?? k.slot}</td>
                <td className="px-4 py-3 whitespace-nowrap">{dataPolska(k.od).iso} – {dataPolska(k.do).iso}</td>
                <td className="px-4 py-3">{zlote(k.cenaGrosze)}</td>
                <td className="px-4 py-3">{s?.wyswietlenia ?? 0} / {s?.klikniecia ?? 0}{k.limitWyswietlen != null && <span className="block text-xs text-pomocniczy">limit {k.limitWyswietlen} (zmierzonych)</span>}</td>
                <td className="px-4 py-3"><Odznaka rodzaj={k.status === "ZAAKCEPTOWANA" ? "ok" : k.status === "ODRZUCONA" ? "blad" : k.status === "DO_AKCEPTACJI" ? "weryfikacja" : "neutralna"}>{ETYKIETY_KAMPANII[k.status]}</Odznaka></td>
              </tr>
            );
          })}
        </Tabela>
      </Sekcja>
    </>
  );
}
