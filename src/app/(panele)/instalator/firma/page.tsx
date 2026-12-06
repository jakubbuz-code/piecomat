import { TytulPanelu } from "@/components/panel/Powloka";
import { Odznaka, Demo } from "@/components/ui/Odznaka";
import { Ikona } from "@/components/ui/Ikona";
import { FormularzDemo } from "@/components/panel/instalator/FormularzDemo";
import { pobierzSesje } from "@/lib/sesja";
import { instalator } from "@/lib/demo/operacje";
import { data } from "@/lib/format";
import Link from "next/link";
import { DoWeryfikacji } from "@/components/ui/Odznaka";
import { FormularzAkcji } from "@/components/panel/FormularzAkcji";
import { bazaDostepna } from "@/lib/db";
import { firmaInstalatora } from "@/lib/instalatorzy/panel";
import { DNI_PRZYPOMNIENIA } from "@/lib/instalatorzy/obszar";
import { stanUmowy } from "@/lib/zgody/umowa";
import { wyslijCertyfikat, zapiszMojKontakt } from "./akcje";

const DZIS = new Date("2026-12-05T00:00:00Z").getTime();
const dni = (d: string) => Math.ceil((new Date(d).getTime() - DZIS) / 86400000);

export const dynamic = "force-dynamic";

export default async function Firma() {
  const sesja = await pobierzSesje();
  if (bazaDostepna() && sesja?.instalatorId && sesja.uid) return <FirmaZBazy id={sesja.instalatorId} />;
  return <FirmaDemo instalatorId={sesja?.instalatorId} />;
}

const ETYKIETY_STANU = { wazny: "ważny", wygasa: "wygasa", wygasl: "wygasł", bez_daty: "bez daty ważności" } as const;
const STATUS_PLIKU = { ZIELONY: "sprawdzony", ZOLTY: "czeka na sprawdzenie", CZERWONY: "odrzucony" } as const;

async function FirmaZBazy({ id }: { id: string }) {
  const [f, umowa] = await Promise.all([firmaInstalatora(id), stanUmowy(id)]);
  if (!f) return <p>Brak danych firmy.</p>;
  const oc = f.certyfikaty.filter((c) => c.rodzaj === "oc");
  return (
    <>
      <TytulPanelu tytul="Firma i certyfikaty" opis={`Status konta: ${f.statusKonta.toLowerCase()}.`} />
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="karta p-5">
          <h2 className="mb-3 text-lg">Dane firmy</h2>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="text-pomocniczy">Nazwa</dt><dd className="font-semibold">{f.nazwa}</dd>
            <dt className="text-pomocniczy">NIP</dt><dd>{f.nip}{f.nipSprawdzono ? <Odznaka rodzaj="ok">sprawdzony</Odznaka> : <DoWeryfikacji />}</dd>
          </dl>
          <p className="mt-2 text-xs text-pomocniczy">Nazwę i NIP zmienia nadzór Piecomatu po weryfikacji.</p>
          <FormularzAkcji akcja={zapiszMojKontakt} przycisk="Zapisz dane kontaktowe" className="mt-4 space-y-3 border-t border-ramka pt-4">
            <label className="etykieta" htmlFor="adres">Adres</label><input id="adres" name="adres" className="pole" defaultValue={f.adres ?? ""} />
            <label className="etykieta" htmlFor="osoba">Osoba kontaktowa</label><input id="osoba" name="osobaKontaktowa" className="pole" required defaultValue={f.osobaKontaktowa ?? ""} />
            <label className="etykieta" htmlFor="tel">Telefon</label><input id="tel" name="telefon" type="tel" className="pole" required defaultValue={f.telefon ?? ""} />
            <label className="etykieta" htmlFor="mail">E-mail</label><input id="mail" name="email" type="email" className="pole" required defaultValue={f.email ?? ""} />
          </FormularzAkcji>
        </section>

        <div className="space-y-6">
          <section className="karta p-5">
            <h2 className="mb-3 text-lg">Uprawnienia, certyfikaty i polisa OC</h2>
            {f.certyfikaty.length === 0 ? <p className="text-sm text-pomocniczy">Brak dokumentów.</p> : (
              <ul className="space-y-3">
                {f.certyfikaty.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <div>
                      <p className="font-semibold">{c.nazwa} <span className="font-normal text-pomocniczy">({c.rodzaj === "oc" ? "polisa OC" : "uprawnienie"})</span></p>
                      <p className="text-pomocniczy">{c.wazneDo ? `ważny do ${data(c.wazneDo.toISOString())}` : "bez daty ważności"}{c.plik ? ` · plik: ${STATUS_PLIKU[c.plik.status]}` : ""}</p>
                    </div>
                    {c.stan === "wazny" ? <Odznaka rodzaj="ok">ważny</Odznaka> : <Odznaka rodzaj="weryfikacja"><Ikona nazwa="ostrzezenie" className="mr-1 h-3.5 w-3.5" />{c.stan === "wygasa" ? `wygasa za ${c.dni} dni` : ETYKIETY_STANU[c.stan]}</Odznaka>}
                  </li>
                ))}
              </ul>
            )}
            {oc.length === 0 && <p className="mt-3 text-sm font-semibold text-amber-900">Brak polisy OC – dodaj dokument.</p>}
            <p className="mt-3 text-xs text-pomocniczy">Przypomnienie pojawia się, gdy do końca ważności zostaje mniej niż {DNI_PRZYPOMNIENIA} dni.</p>
            <FormularzAkcji akcja={wyslijCertyfikat} przycisk="Wyślij dokument" drugi className="mt-4 space-y-3 border-t border-ramka pt-4">
              <label className="etykieta" htmlFor="rodzaj">Rodzaj</label>
              <select id="rodzaj" name="rodzaj" className="pole" defaultValue="uprawnienie"><option value="uprawnienie">Uprawnienie / certyfikat / autoryzacja</option><option value="oc">Polisa OC</option></select>
              <label className="etykieta" htmlFor="nazwa-cert">Nazwa</label><input id="nazwa-cert" name="nazwa" className="pole" required placeholder="np. F-gaz" />
              <label className="etykieta" htmlFor="wazne">Ważny do</label><input id="wazne" name="wazneDo" type="date" className="pole" required />
              <label className="etykieta" htmlFor="plik">Plik (PDF, JPG, PNG)</label><input id="plik" name="plik" type="file" accept=".pdf,.jpg,.jpeg,.png" className="pole py-2.5" required />
            </FormularzAkcji>
          </section>

          <section className="karta p-5">
            <h2 className="mb-3 text-lg">Umowa z Piecomatem</h2>
            {umowa.aktualna ? (
              <p className="text-sm">Obowiązująca wersja: <strong>{umowa.aktualna.wersja}</strong> – {umowa.zaakceptowana ? <Odznaka rodzaj="ok">zaakceptowana</Odznaka> : <><Odznaka rodzaj="weryfikacja">czeka na akceptację</Odznaka> <Link className="link" href="/instalator/umowa">Przejdź</Link></>}</p>
            ) : <p className="text-sm text-pomocniczy">Umowa w przygotowaniu.</p>}
          </section>
        </div>
      </div>
    </>
  );
}

async function FirmaDemo({ instalatorId }: { instalatorId?: string }) {
  const f = instalator(instalatorId ?? "i1");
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
