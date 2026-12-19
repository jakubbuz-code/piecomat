import Link from "next/link";
import { Demo, Odznaka } from "@/components/ui/Odznaka";
import { Tabela, TytulPanelu } from "@/components/panel/Powloka";
import { KomunikatDemo, Sekcja } from "@/components/panel/nadzor/Wspolne";
import { FormularzAkcji } from "@/components/panel/portfel/FormularzAkcji";
import { bazaDostepna, db } from "@/lib/db";
import { wymagajRoli } from "@/lib/sesja";
import { dataGodzina } from "@/lib/format";
import { kategorie } from "@/lib/demo/katalog";
import { KLUCZ_OFERT, scalFlage } from "@/lib/moduly/flagi";
import { przelaczModul } from "../kampanie/akcje";
import { zapiszOferte } from "./akcje";

export const dynamic = "force-dynamic";

type Oferta = Awaited<ReturnType<ReturnType<typeof db>["kategoriaOferty"]["findMany"]>>[number];

function PolaOferty({ o }: { o?: Oferta }) {
  const id = (k: string) => `${o?.id ?? "nowa"}-${k}`;
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 [&>*]:min-w-0">
        <div><label className="etykieta" htmlFor={id("nazwa")}>Nazwa</label><input id={id("nazwa")} name="nazwa" className="pole" required defaultValue={o?.nazwa} /></div>
        <div><label className="etykieta" htmlFor={id("slug")}>Identyfikator</label><input id={id("slug")} name="slug" className="pole" required defaultValue={o?.slug} /></div>
        <div><label className="etykieta" htmlFor={id("partner")}>Partner</label><input id={id("partner")} name="partner" className="pole" defaultValue={o?.partner ?? ""} placeholder="do wyboru" /></div>
        <div><label className="etykieta" htmlFor={id("kanal")}>Przekazanie zapytania</label>
          <select id={id("kanal")} name="kanal" className="pole" defaultValue={o?.kanal ?? "email"}><option value="email">e-mail (skrzynka nadawcza – atrapa)</option><option value="webhook">webhook (atrapa – bez wysyłki)</option></select></div>
        <div><label className="etykieta" htmlFor={id("adres")}>Adres e-mail albo URL webhooka partnera</label><input id={id("adres")} name="adres" className="pole" defaultValue={o?.adres ?? ""} /></div>
        <div><label className="etykieta" htmlFor={id("sekret")}>Sekret podpisu webhooka {o?.sekret ? "(ustawiony – wpisz, by zmienić)" : ""}</label><input id={id("sekret")} name="sekret" type="password" className="pole" autoComplete="off" /></div>
        <div className="sm:col-span-2"><label className="etykieta" htmlFor={id("opis")}>Opis dla klienta</label><input id={id("opis")} name="opis" className="pole" maxLength={300} defaultValue={o?.opis ?? ""} /></div>
        <div><label className="etykieta" htmlFor={id("kolejnosc")}>Kolejność</label><input id={id("kolejnosc")} name="kolejnosc" inputMode="numeric" className="pole" defaultValue={o?.kolejnosc ?? 0} /></div>
      </div>
      <details><summary className="cursor-pointer text-sm font-semibold">Reguła: pokazuj przy kategoriach doboru ({o?.pokazPrzyKategoriach.length ?? 0})</summary>
        <div className="mt-2 grid gap-1 sm:grid-cols-2">{kategorie.map((k) => <label key={k.slug} className="flex items-center gap-2 text-sm"><input type="checkbox" name="pokazPrzyKategoriach" value={k.slug} defaultChecked={o?.pokazPrzyKategoriach.includes(k.slug)} className="h-4 w-4" />{k.nazwa}</label>)}</div>
      </details>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="pokazGdyBrakOcieplenia" defaultChecked={o?.pokazGdyBrakOcieplenia} className="h-4 w-4" /> Pokazuj, gdy dom bez ocieplenia</label>
      <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" name="aktywna" defaultChecked={o?.aktywna} className="h-4 w-4" /> Oferta aktywna (wymaga partnera i adresu)</label>
    </div>
  );
}

export default async function Oferty() {
  await wymagajRoli("nadzor", "admin");
  const naglowek = <TytulPanelu tytul="Oferty dodatkowe" opis="Kategorie ofert partnerów (15f) pokazywane po wyniku doboru jako osobny blok. Nie wpływają na dobór ani ocenę." akcje={<Link href="/panel/kampanie" className="przycisk-drugi">Kampanie reklamowe</Link>} />;
  if (!bazaDostepna()) return <>{naglowek}<KomunikatDemo>Oferty wymagają bazy danych.</KomunikatDemo></>;
  const [flaga, lista, zgloszenia] = await Promise.all([
    db().konfiguracja.findUnique({ where: { klucz: KLUCZ_OFERT } }),
    db().kategoriaOferty.findMany({ orderBy: [{ kolejnosc: "asc" }, { nazwa: "asc" }], include: { _count: { select: { zgloszenia: true } } } }),
    db().zgloszenieOferty.findMany({ orderBy: { utworzono: "desc" }, take: 30, include: { kategoria: { select: { nazwa: true } } } }),
  ]);
  return (
    <>
      {naglowek}
      <KomunikatDemo>Przekazanie do partnera działa jako atrapa: e-mail trafia tylko do skrzynki nadawczej, webhook nie jest wysyłany. Dane klienta trafiają do partnera wyłącznie po osobnej zgodzie zapisanej w logu zgód.</KomunikatDemo>
      <Sekcja tytul="Moduł ofert dodatkowych" opis="Domyślnie wyłączony. Każda oferta ma też własny przełącznik „aktywna”.">
        <FormularzAkcji akcja={przelaczModul.bind(null, KLUCZ_OFERT)} przycisk="Zapisz" className="karta flex flex-wrap items-center gap-4 p-5">
          <label className="flex items-center gap-3 font-semibold"><input type="checkbox" name="wlaczony" defaultChecked={scalFlage(flaga?.wartosc).wlaczony} className="h-5 w-5" /> Oferty dodatkowe włączone</label>
        </FormularzAkcji>
      </Sekcja>
      <Sekcja tytul={`Kategorie ofert (${lista.length})`} opis="Raport dla partnera: liczba przekazanych zapytań dziennie.">
        <div className="mb-2"><a className="link text-sm" href="/api/panel/oferty/raport">Eksport raportu partnerów (CSV)</a></div>
        <ul className="space-y-3">
          {lista.map((o) => (
            <li key={o.id} className="karta p-5">
              <details>
                <summary className="flex cursor-pointer flex-wrap items-center gap-2">
                  <strong>{o.nazwa}</strong> {o.demo && <Demo />}
                  <Odznaka rodzaj={o.aktywna ? "ok" : "neutralna"}>{o.aktywna ? "aktywna" : "wyłączona"}</Odznaka>
                  <span className="text-sm text-pomocniczy">partner: {o.partner ?? "do wyboru"} · {o.kanal} · zgłoszeń: {o._count.zgloszenia}</span>
                </summary>
                <FormularzAkcji akcja={zapiszOferte.bind(null, o.id)} przycisk="Zapisz ofertę" className="mt-4 space-y-3"><PolaOferty o={o} /></FormularzAkcji>
              </details>
            </li>
          ))}
        </ul>
        <details className="karta mt-4 p-5">
          <summary className="cursor-pointer font-semibold">Dodaj kategorię oferty</summary>
          <FormularzAkcji akcja={zapiszOferte.bind(null, null)} przycisk="Dodaj" className="mt-4 space-y-3"><PolaOferty /></FormularzAkcji>
        </details>
      </Sekcja>
      <Sekcja tytul="Ostatnie zgłoszenia do partnerów">
        <Tabela naglowki={["Kiedy", "Oferta", "Klient", "Kanał", "Status"]}>
          {zgloszenia.length === 0 && <tr><td colSpan={5} className="px-4 py-6 text-pomocniczy">Brak zgłoszeń.</td></tr>}
          {zgloszenia.map((z) => (
            <tr key={z.id}>
              <td className="px-4 py-3 whitespace-nowrap">{dataGodzina(z.utworzono)}</td>
              <td className="px-4 py-3">{z.kategoria.nazwa} {z.demo && <Demo />}</td>
              <td className="px-4 py-3">{z.zanonimizowano ? "(zanonimizowano)" : `${z.imie}, ${z.kodPocztowy ?? "—"}`}</td>
              <td className="px-4 py-3">{z.kanal}</td>
              <td className="px-4 py-3"><Odznaka rodzaj={z.status === "BLAD" ? "blad" : z.status === "DOSTARCZONE" ? "ok" : "weryfikacja"}>{z.status.toLowerCase()}</Odznaka><span className="block text-xs text-pomocniczy">{z.odpowiedz}</span></td>
            </tr>
          ))}
        </Tabela>
      </Sekcja>
    </>
  );
}
