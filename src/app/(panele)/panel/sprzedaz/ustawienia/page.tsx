import Link from "next/link";
import { notFound } from "next/navigation";
import { bazaDostepna, db } from "@/lib/db";
import { dataGodzina } from "@/lib/format";
import { doPola, zlote } from "@/lib/portfel/ustawienia";
import { TytulPanelu } from "@/components/panel/Powloka";
import { Sekcja } from "@/components/panel/nadzor/Wspolne";
import { FormularzAkcji } from "@/components/panel/ceny/FormularzAkcji";
import { regulaminAktualny, ustawieniaSprzedazy } from "@/lib/sprzedaz/serwer";
import { akcjaRegulamin, akcjaUstawienia } from "../akcje";

export const dynamic = "force-dynamic";

export default async function UstawieniaSprzedazy() {
  if (!bazaDostepna()) notFound();
  const [u, r, wersje] = await Promise.all([ustawieniaSprzedazy(), regulaminAktualny(), db().regulaminSprzedazy.findMany({ orderBy: { wersja: "desc" }, select: { wersja: true, szkic: true, utworzyl: true, utworzono: true } })]);
  return (
    <>
      <Link href="/panel/sprzedaz" className="link text-sm">← Sprzedaż i płatności</Link>
      <div className="mt-3"><TytulPanelu tytul="Zaliczka i regulamin sprzedaży" /></div>
      <Sekcja tytul="Zaliczka" opis="Kwota zaliczki brutto. Puste pole = zaliczka niedostępna (klient płaci całość). Brak wartości domyślnej.">
        <div className="karta p-5">
          <p className="mb-3 text-sm">Teraz: <strong>{u.zaliczkaGrosze == null ? "niedostępna (do ustalenia)" : zlote(u.zaliczkaGrosze)}</strong></p>
          <FormularzAkcji akcja={akcjaUstawienia} przycisk="Zapisz" className="flex flex-wrap items-end gap-3">
            <div><label className="etykieta" htmlFor="zaliczka">Kwota zaliczki [zł]</label><input id="zaliczka" name="zaliczka" className="pole w-48" inputMode="decimal" defaultValue={doPola(u.zaliczkaGrosze)} placeholder="puste = brak" /></div>
          </FormularzAkcji>
        </div>
      </Sekcja>
      <Sekcja tytul="Regulamin sprzedaży" opis="Każdy zapis tworzy nową wersję (historia zostaje). Klient akceptuje konkretną wersję – zapisujemy ją przy zamówieniu. Treść docelową przygotowuje prawnik.">
        <div className="karta p-5">
          <FormularzAkcji akcja={akcjaRegulamin} przycisk="Zapisz nową wersję">
            <label className="etykieta" htmlFor="tresc">Treść (wersja {r.wersja}{r.szkic ? ", szkic" : ""})</label>
            <textarea id="tresc" name="tresc" className="pole min-h-96 font-mono text-xs" defaultValue={r.tresc} />
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="szkic" value="tak" defaultChecked={r.szkic} /> szkic (wyświetlany z ostrzeżeniem „do uzupełnienia przez prawnika”)</label>
          </FormularzAkcji>
          {wersje.length > 0 && <ul className="mt-4 space-y-1 text-xs text-pomocniczy">{wersje.map((w) => <li key={w.wersja}>wersja {w.wersja}{w.szkic ? " (szkic)" : ""} · {dataGodzina(w.utworzono)} · {w.utworzyl}</li>)}</ul>}
        </div>
      </Sekcja>
    </>
  );
}
