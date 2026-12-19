import Link from "next/link";
import { TytulPanelu } from "@/components/panel/Powloka";
import { KomunikatDemo } from "@/components/panel/nadzor/Wspolne";
import { FormularzAkcji } from "@/components/panel/FormularzAkcji";
import { Demo } from "@/components/ui/Odznaka";
import { bazaDostepna, db } from "@/lib/db";
import { dataGodzina, kwota } from "@/lib/format";
import { podpowiedzPoNazwie } from "@/lib/gdzieKupic/dopasowanie";
import { param, type SP } from "@/components/porownaj/pomocnicze";
import { pomin, pominWszystkie, powiaz } from "../akcje";

const NA_STRONE = 50;

export default async function KolejkaDopasowan({ searchParams }: { searchParams: Promise<SP> }) {
  if (!bazaDostepna()) return <KomunikatDemo>Kolejka dopasowań wymaga bazy danych.</KomunikatDemo>;
  const sp = await searchParams;
  const zrodlo = param(sp, "zrodlo");
  const where = { status: "OCZEKUJE" as const, ...(zrodlo ? { zrodloId: zrodlo } : {}) };
  const [pozycje, ile, zrodla, produkty] = await Promise.all([
    db().dopasowanieOferty.findMany({ where, orderBy: [{ ostatnio: "desc" }, { nazwa: "asc" }], take: NA_STRONE, include: { zrodlo: { select: { sklep: true, demo: true } } } }),
    db().dopasowanieOferty.count({ where }),
    db().zrodloOfert.findMany({ orderBy: { sklep: "asc" }, select: { id: true, sklep: true, _count: { select: { dopasowania: { where: { status: "OCZEKUJE" } } } } } }),
    db().produkt.findMany({ where: { jestOsprzetem: false, status: { not: "ODRZUCONE" } }, orderBy: [{ producent: { nazwa: "asc" } }, { model: "asc" }], select: { id: true, model: true, producent: { select: { nazwa: true } } } }),
  ]);
  const lista = produkty.map((p) => ({ id: p.id, producent: p.producent.nazwa, model: p.model }));
  return (
    <>
      <TytulPanelu tytul="Kolejka dopasowań ofert" opis="Pozycje feedów bez dopasowania po EAN ani kodzie producenta. Decyzja jest zapamiętana dla kolejnych importów." akcje={<Link href="/panel/gdzie-kupic" className="link text-sm">← sklepy</Link>} />
      <nav className="mb-4 flex flex-wrap gap-2 text-sm" aria-label="Sklepy">
        <Link href="/panel/gdzie-kupic/dopasowania" className={`rounded-full border px-3 py-1 ${!zrodlo ? "border-granat bg-granat text-biel" : "border-ramka"}`}>Wszystkie</Link>
        {zrodla.filter((z) => z._count.dopasowania > 0 || z.id === zrodlo).map((z) => (
          <Link key={z.id} href={`?zrodlo=${z.id}`} className={`rounded-full border px-3 py-1 ${z.id === zrodlo ? "border-granat bg-granat text-biel" : "border-ramka"}`}>{z.sklep} ({z._count.dopasowania})</Link>
        ))}
      </nav>
      {zrodlo && ile > 0 && (
        <div className="mb-4"><FormularzAkcji akcja={pominWszystkie.bind(null, zrodlo)} przycisk={`Pomiń wszystkie oczekujące (${ile})`} drugi potwierdz="Pominąć wszystkie oczekujące pozycje tego sklepu? Nie wrócą do kolejki." /></div>
      )}
      <p className="mb-3 text-sm text-pomocniczy">Oczekuje: {ile}{ile > NA_STRONE ? ` (pokazujemy ${NA_STRONE} najnowszych)` : ""}.</p>
      <ul className="space-y-3">
        {pozycje.map((d) => {
          const podpowiedz = podpowiedzPoNazwie(d.nazwa, lista);
          return (
            <li key={d.id} className="karta grid gap-4 p-4 lg:grid-cols-[1fr_minmax(0,420px)]">
              <div className="min-w-0 text-sm">
                <p className="font-semibold">{d.nazwa ?? "(bez nazwy)"} {d.zrodlo.demo && <Demo />}</p>
                <p className="text-pomocniczy">{d.zrodlo.sklep} · {d.cenaBrutto ? kwota(d.cenaBrutto.toNumber()) : "brak ceny"} · EAN: {d.ean ?? "—"} · kod: {d.kodProducenta ?? "—"} · ostatnio w feedzie: {dataGodzina(d.ostatnio)}</p>
                {d.url && <a href={d.url} className="link break-all text-xs" target="_blank" rel="noopener noreferrer nofollow">{d.url}</a>}
              </div>
              <div className="flex flex-wrap items-end gap-2">
                <FormularzAkcji akcja={powiaz.bind(null, d.id)} przycisk="Powiąż" className="flex flex-1 flex-wrap items-end gap-2">
                  <div className="min-w-0 flex-1"><label className="etykieta" htmlFor={`p-${d.id}`}>Produkt{podpowiedz ? " (podpowiedź po nazwie)" : ""}</label>
                    <select id={`p-${d.id}`} name="produktId" className="pole" defaultValue={podpowiedz?.id ?? ""} required>
                      <option value="">— wybierz —</option>
                      {lista.map((p) => <option key={p.id} value={p.id}>{p.producent} {p.model}</option>)}
                    </select></div>
                </FormularzAkcji>
                <FormularzAkcji akcja={pomin.bind(null, d.id)} przycisk="Pomiń" drugi />
              </div>
            </li>
          );
        })}
        {!pozycje.length && <li className="karta p-4 text-sm text-pomocniczy">Kolejka pusta.</li>}
      </ul>
    </>
  );
}
