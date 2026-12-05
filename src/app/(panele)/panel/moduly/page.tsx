import Link from "next/link";
import { Demo } from "@/components/ui/Odznaka";
import { TytulPanelu } from "@/components/panel/Powloka";
import { KomunikatDemo, Przelacznik, PrzyciskDemo, Sekcja } from "@/components/panel/nadzor/Wspolne";
import { konfiguracja } from "@/lib/konfiguracja";
import { bazaDostepna, db } from "@/lib/db";
import { KLUCZ_USTAWIEN, wczytajUstawienia } from "@/lib/czasReakcji/serwer";
import { FormularzCzasu } from "./FormularzCzasu";
import { FormularzAkcji } from "@/components/panel/FormularzAkcji";
import { Odznaka } from "@/components/ui/Odznaka";
import { wczytajModuly } from "@/lib/moduly/serwer";
import { NAZWY_MODULOW, type Modul } from "@/lib/moduly/ustawienia";
import { brakiFinansowania } from "@/lib/finansowanie/reguly";
import { akcjaPrzelaczniki } from "../obsluga-klienta/akcje";

export const dynamic = "force-dynamic";

/** Moduły jeszcze bez zapisu (pokazowe). Moduły fazy D mają prawdziwe przełączniki powyżej. */
const moduly = [
  { n: "15f Oferty dodatkowe", w: false }, { n: "15g Reklamy", w: false }, { n: "15j Centralka", w: false },
  { n: "SMS przy podwyższonym ryzyku", w: false },
];

const OPISY_D: Record<Modul, { opis: string; href: string }> = {
  przeglady: { opis: "Przypomnienia o przeglądach i zapytania serwisowe po potwierdzeniu klienta. Zapis montażu działa zawsze.", href: "/panel/przeglady" },
  wnioski: { opis: "Lista dokumentów wg scenariusza, upload, status wniosku i przypomnienia o brakach.", href: "/panel/wnioski" },
  opinie: { opis: "Publikacja zatwierdzonych opinii. Zbieranie i moderacja działają niezależnie (ustawienia w zakładce opinii).", href: "/panel/opinie" },
  finansowanie: { opis: "Kalkulator raty i przykład reprezentatywny – widoczne dopiero przy komplecie parametrów partnera.", href: "/panel/finansowanie" },
};

export default async function Moduly() {
  const g = konfiguracja.godzinyCallCenter.wartosc;
  const baza = bazaDostepna();
  const czas = baza ? await wczytajUstawienia() : null;
  const wpis = baza ? await db().konfiguracja.findUnique({ where: { klucz: KLUCZ_USTAWIEN } }) : null;
  const d = baza ? await wczytajModuly() : null;
  return (
    <>
      <TytulPanelu tytul="Moduły i przełączniki" opis="Włączanie funkcji opcjonalnych." akcje={<Demo />} />
      {czas && (
        <Sekcja tytul="15a Czas reakcji instalatora" opis="Limit na przyjęcie zapytania. Po jego upływie zapytanie przechodzi do kolejnej firmy z regionu (wg kolejności przydziałów) albo do kolejki ręcznej. Klient nie widzi przekazania.">
          <FormularzCzasu ustawienia={czas} zatwierdzil={wpis?.zatwierdzil ?? null} />
        </Sekcja>
      )}
      {d && (
        <Sekcja tytul="Obsługa klienta po zapytaniu (faza D)" opis="Przełączniki zapisywane w bazie (z wpisem do logu audytu). Parametry każdego modułu w jego zakładce.">
          <FormularzAkcji akcja={akcjaPrzelaczniki} przycisk="Zapisz przełączniki" className="karta divide-y divide-ramka px-5 [&>button]:my-4">
            {(Object.keys(NAZWY_MODULOW) as Modul[]).map((m) => (
              <label key={m} className="flex cursor-pointer items-start gap-3 py-3">
                <input type="checkbox" name={`modul-${m}`} defaultChecked={d[m].wlaczony} className="mt-1 h-5 w-5 accent-zar" />
                <span><span className="font-semibold">{NAZWY_MODULOW[m]}</span> {d[m].wlaczony ? <Odznaka rodzaj="ok">włączony</Odznaka> : <Odznaka>wyłączony</Odznaka>}
                  {m === "finansowanie" && d.finansowanie.wlaczony && brakiFinansowania(d.finansowanie).length > 0 && <Odznaka rodzaj="weryfikacja">ukryty – brak parametrów partnera</Odznaka>}
                  <span className="block text-sm text-pomocniczy">{OPISY_D[m].opis} <Link className="link" href={OPISY_D[m].href}>Ustawienia</Link></span></span>
              </label>
            ))}
          </FormularzAkcji>
        </Sekcja>
      )}
      <KomunikatDemo />
      <Sekcja tytul="Pozostałe moduły (pokazowe)">
        <form className="karta divide-y divide-ramka px-5">
          {moduly.map((m) => <Przelacznik key={m.n} nazwa={m.n} wlaczony={m.w} />)}
          <div className="py-4"><PrzyciskDemo>Zapisz</PrzyciskDemo></div>
        </form>
      </Sekcja>
      <Sekcja tytul="Godziny call center">
        <div className="karta p-5 text-sm">
          <p className="font-semibold">{g.od}–{g.do}, {g.dni}</p>
          <p className="mt-1 text-pomocniczy">Poza godzinami zapytania trafiają do kolejki na następny dzień roboczy.</p>
        </div>
      </Sekcja>
      <Sekcja tytul="15i Portfel instalatora i KSeF" opis="Przełącznik, cena zapytania i fakturowanie ustawia się w zakładce portfela.">
        <Link className="link" href="/panel/portfel">Przejdź do ustawień portfela</Link>
      </Sekcja>
      <Sekcja tytul="Okresy retencji RODO" opis="Ustawiane w zakładce RODO.">
        <a className="link" href="/panel/rodo">Przejdź do ustawień RODO</a>
      </Sekcja>
    </>
  );
}
