import { TytulPanelu } from "@/components/panel/Powloka";
import { Odznaka, Demo } from "@/components/ui/Odznaka";
import { Ikona } from "@/components/ui/Ikona";
import { FormularzDemo } from "@/components/panel/instalator/FormularzDemo";
import { pobierzSesje } from "@/lib/sesja";
import { instalator } from "@/lib/demo/operacje";
import { data } from "@/lib/format";

const DZIS = new Date("2026-12-05T00:00:00Z").getTime();
const dni = (d: string) => Math.ceil((new Date(d).getTime() - DZIS) / 86400000);

export default async function Firma() {
  const sesja = await pobierzSesje();
  const f = instalator(sesja?.instalatorId ?? "i1");
  if (!f) return <p>Brak danych firmy.</p>;
  return (
    <>
      <TytulPanelu tytul="Firma i certyfikaty" akcje={<Demo />} />
      <div className="grid gap-6 lg:grid-cols-2">
        <FormularzDemo przycisk="Zapisz dane firmy" className="karta p-5">
          <h2 className="mb-3 text-lg">Dane firmy</h2>
          <label className="etykieta" htmlFor="nazwa">Nazwa</label><input id="nazwa" className="pole" defaultValue={f.nazwa} />
          <label className="etykieta mt-3" htmlFor="nip">NIP</label><input id="nip" className="pole" defaultValue={f.nip} />
          <label className="etykieta mt-3" htmlFor="miasto">Miasto</label><input id="miasto" className="pole" defaultValue={f.miasto} />
          <h3 className="mt-5 mb-2 font-bold">Osoba kontaktowa</h3>
          <label className="etykieta" htmlFor="osoba">Imię i nazwisko</label><input id="osoba" className="pole" defaultValue="Jan Demo" />
          <label className="etykieta mt-3" htmlFor="tel">Telefon</label><input id="tel" className="pole" defaultValue="+48 600 000 000" />
          <label className="etykieta mt-3" htmlFor="mail">E-mail</label><input id="mail" type="email" className="pole" defaultValue="biuro@example.com" />
        </FormularzDemo>

        <div className="space-y-6">
          <section className="karta p-5">
            <h2 className="mb-3 text-lg">Certyfikaty</h2>
            {f.certyfikaty.length === 0 ? <p className="text-sm text-pomocniczy">Brak certyfikatów.</p> : (
              <ul className="space-y-3">
                {f.certyfikaty.map((c) => {
                  const d = dni(c.wazneDo);
                  const ostrz = d < 30;
                  return (
                    <li key={c.nazwa} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                      <div><p className="font-semibold">{c.nazwa}</p><p className="text-pomocniczy">ważny do {data(c.wazneDo)}</p></div>
                      {ostrz ? <Odznaka rodzaj="weryfikacja"><Ikona nazwa="ostrzezenie" className="mr-1 h-3.5 w-3.5" />{d < 0 ? "wygasł" : `wygasa za ${d} dni`}</Odznaka> : <Odznaka rodzaj="ok">ważny</Odznaka>}
                    </li>
                  );
                })}
              </ul>
            )}
            <p className="mt-3 text-xs text-pomocniczy">Przypomnienie pojawia się, gdy do końca ważności zostaje mniej niż 30 dni.</p>
            <FormularzDemo przycisk="Wyślij certyfikat" drugi className="mt-4 border-t border-ramka pt-4">
              <label className="etykieta" htmlFor="plik">Nowy certyfikat (PDF, JPG)</label>
              <input id="plik" type="file" accept=".pdf,.jpg,.jpeg,.png" className="pole py-2.5" />
            </FormularzDemo>
          </section>

          <section className="karta p-5">
            <h2 className="mb-3 text-lg">Ubezpieczenie OC</h2>
            <p className="text-sm">{f.certyfikaty.find((c) => c.nazwa.startsWith("OC")) ? "Polisa OC dodana jako certyfikat." : "Brak polisy OC w systemie – dodaj dokument."}</p>
            <p className="mt-1 text-xs text-pomocniczy">Dane pokazowe.</p>
          </section>

          <section className="karta p-5">
            <h2 className="mb-3 text-lg">Umowa z Piecomatem</h2>
            <p className="text-sm">Zaakceptowana wersja: <strong>1.0 (demo)</strong>, data akceptacji: <strong>{data("2026-09-01")}</strong>.</p>
          </section>
        </div>
      </div>
    </>
  );
}
