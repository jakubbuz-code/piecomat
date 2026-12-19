import Link from "next/link";
import { notFound } from "next/navigation";
import { bazaDostepna, db } from "@/lib/db";
import { dataGodzina } from "@/lib/format";
import { ETYKIETY_STATUSU_ZAMOWIENIA } from "@/lib/hurtownie/zamowienia";
import { Tabela, TytulPanelu } from "@/components/panel/Powloka";
import { Sekcja } from "@/components/panel/nadzor/Wspolne";
import { Demo } from "@/components/ui/Odznaka";
import { FormularzAkcji } from "@/components/panel/ceny/FormularzAkcji";
import { nowyZBom } from "./akcje";

export default async function Zamowienia() {
  if (!bazaDostepna()) notFound();
  const [lista, hurtownie] = await Promise.all([
    db().zamowienieHurtowni.findMany({ orderBy: { utworzono: "desc" }, take: 100, include: { hurtownia: { select: { nazwa: true } }, zapytanie: { select: { numer: true } }, zamowienieKlienta: { select: { id: true, numer: true } }, _count: { select: { pozycje: true } } } }),
    db().hurtownia.findMany({ where: { aktywna: true }, orderBy: { nazwa: "asc" }, select: { id: true, nazwa: true, demo: true } }),
  ]);
  return (
    <>
      <TytulPanelu tytul="Zamówienia do hurtowni" opis="Zamówienia z pozycji BOM zestawu, statusy i eksport CSV. Wysyłka e-mailem przez skrzynkę nadawczą (dostawca e-mail to atrapa). Zamówienia opłacone przez klientów tworzysz w „Sprzedaż i płatności”." />
      <Sekcja tytul="Nowe zamówienie z BOM zapytania" opis="Tylko dla zapytań z konfiguracją zweryfikowaną przez instalatora (sekcja 11). Prace montażowe nie trafiają do zamówienia.">
        <div className="karta p-5">
          {hurtownie.length === 0 ? <p className="text-sm text-pomocniczy">Najpierw dodaj hurtownię w <Link className="link" href="/panel/ceny">Ceny i import</Link>.</p> : (
            <FormularzAkcji akcja={nowyZBom} przycisk="Utwórz szkic zamówienia" className="flex flex-wrap items-end gap-3">
              <div><label className="etykieta" htmlFor="z-numer">Numer zapytania</label><input id="z-numer" name="numer" className="pole w-56" placeholder="PCM-2026-00001" required /></div>
              <div><label className="etykieta" htmlFor="z-h">Hurtownia</label><select id="z-h" name="hurtowniaId" className="pole w-64">{hurtownie.map((h) => <option key={h.id} value={h.id}>{h.nazwa}{h.demo ? " (demo)" : ""}</option>)}</select></div>
            </FormularzAkcji>
          )}
        </div>
      </Sekcja>
      <Sekcja tytul="Zamówienia">
        {lista.length === 0 ? <p className="text-sm text-pomocniczy">Brak zamówień.</p> : (
          <Tabela naglowki={["Numer", "Hurtownia", "Zapytanie", "Pozycje", "Status", "Utworzono"]}>
            {lista.map((z) => (
              <tr key={z.id}>
                <td className="px-4 py-3"><Link className="link font-semibold" href={`/panel/zamowienia/${z.id}`}>{z.numer}</Link> {z.demo && <Demo />}</td>
                <td className="px-4 py-3">{z.hurtownia.nazwa}</td>
                <td className="px-4 py-3">{z.zapytanie?.numer ?? "–"}{z.zamowienieKlienta && <> · <Link className="link" href={`/panel/sprzedaz/${z.zamowienieKlienta.id}`}>{z.zamowienieKlienta.numer}</Link></>}</td>
                <td className="px-4 py-3">{z._count.pozycje}</td>
                <td className="px-4 py-3">{ETYKIETY_STATUSU_ZAMOWIENIA[z.status]}</td>
                <td className="px-4 py-3">{dataGodzina(z.utworzono)}</td>
              </tr>
            ))}
          </Tabela>
        )}
      </Sekcja>
    </>
  );
}
