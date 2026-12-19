import { Demo, Odznaka } from "@/components/ui/Odznaka";
import { Tabela, TytulPanelu } from "@/components/panel/Powloka";
import { KomunikatDemo, PrzyciskDemo, Sekcja } from "@/components/panel/nadzor/Wspolne";
import { zapytania } from "@/lib/demo/operacje";
import { dataGodzina } from "@/lib/format";
import { trybDemo } from "@/lib/demo/tryb";

const dedykowane = ["Pipedrive", "HubSpot", "Bitrix24", "livespace", "finergy-crm"];
const mapowanie = [["numer", "external_id"], ["klient.imie", "contact_name"], ["klient.telefon", "phone"], ["klient.email", "email"], ["kategoria", "category"], ["wojewodztwo", "region"], ["wycenaBrutto", "estimate_gross"]];

export default function Crm() {
  // Poza trybem demo nie pokazujemy atrapy konfiguracji ani fikcyjnych wysyłek (AUD-032).
  if (!trybDemo()) {
    return (
      <>
        <TytulPanelu tytul="Łączniki CRM" opis="Przekazywanie zapytań do systemów instalatorów." />
        <div className="karta space-y-2 p-5 text-sm">
          <p>Instalatorzy konfigurują webhook samodzielnie w panelu firmy (Integracje). Log dostarczeń każdego zapytania jest w „Zapytania i dostarczenia”.</p>
          <p className="text-pomocniczy">Łączniki dedykowane (Pipedrive, HubSpot, Bitrix24 i inne) – planowane, do zbudowania po weryfikacji API danego CRM.</p>
        </div>
      </>
    );
  }
  const wysylki = zapytania.flatMap((z) => z.dostarczenia.filter((d) => d.kanal.toLowerCase().includes("crm") || d.kanal === "webhook").map((d) => ({ z, d }))).slice(0, 8);
  return (
    <>
      <TytulPanelu tytul="Łączniki CRM" opis="Przekazywanie zapytań do systemów instalatorów." akcje={<Demo />} />
      <KomunikatDemo />
      <Sekcja tytul="Ogólny webhook">
        <form className="karta space-y-4 p-5">
          <div><label className="etykieta" htmlFor="url">URL</label><input id="url" type="url" className="pole" placeholder="https://" /></div>
          <div><label className="etykieta" htmlFor="sekret">Sekret HMAC</label><input id="sekret" type="password" className="pole" defaultValue="sekret-demo-0000" autoComplete="off" /></div>
          <div>
            <h3 className="text-sm">Mapowanie pól</h3>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {mapowanie.map(([a, b]) => (
                <div key={a} className="flex items-center gap-2 text-sm"><code className="rounded bg-popiol px-2 py-1 text-xs">{a}</code><span aria-hidden>→</span><input aria-label={`Pole docelowe dla ${a}`} className="pole min-h-10" defaultValue={b} /></div>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3"><PrzyciskDemo>Test połączenia</PrzyciskDemo><PrzyciskDemo drugi>Zapisz</PrzyciskDemo></div>
        </form>
      </Sekcja>
      <Sekcja tytul="Łączniki dedykowane">
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {dedykowane.map((n) => <li key={n} className="karta flex items-center justify-between p-4"><span className="font-semibold">{n}</span><Odznaka rodzaj="neutralna">planowany</Odznaka></li>)}
          <li className="karta flex items-center justify-between border-granat/30 p-4"><span className="font-semibold">Mock CRM</span><Odznaka rodzaj="demo">aktywny</Odznaka></li>
        </ul>
      </Sekcja>
      <Sekcja tytul="Ostatnie wysyłki">
        <Tabela naglowki={["Zapytanie", "Kanał", "Status", "Próba", "Czas", "Kiedy"]}>
          {wysylki.map(({ z, d }, i) => (
            <tr key={i}>
              <td className="px-4 py-3">{z.numer}</td><td className="px-4 py-3">{d.kanal}</td>
              <td className="px-4 py-3"><Odznaka rodzaj={d.status === "dostarczone" ? "partner" : d.status === "blad" ? "blad" : "weryfikacja"}>{d.status.replace("_", " ")}</Odznaka></td>
              <td className="px-4 py-3">{d.proba}</td><td className="px-4 py-3">{d.ms == null ? "—" : `${d.ms} ms`}</td><td className="px-4 py-3">{dataGodzina(d.kiedy)}</td>
            </tr>
          ))}
        </Tabela>
      </Sekcja>
    </>
  );
}
