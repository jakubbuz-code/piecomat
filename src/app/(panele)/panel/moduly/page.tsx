import Link from "next/link";
import { Demo } from "@/components/ui/Odznaka";
import { TytulPanelu } from "@/components/panel/Powloka";
import { KomunikatDemo, Przelacznik, PrzyciskDemo, Sekcja } from "@/components/panel/nadzor/Wspolne";
import { konfiguracja } from "@/lib/konfiguracja";
import { bazaDostepna, db } from "@/lib/db";
import { KLUCZ_USTAWIEN, wczytajUstawienia } from "@/lib/czasReakcji/serwer";
import { FormularzCzasu } from "./FormularzCzasu";
import { Odznaka } from "@/components/ui/Odznaka";
import { KLUCZ_OFERT, KLUCZ_REKLAM, scalFlage } from "@/lib/moduly/flagi";
import { KLUCZ_CENTRALKI, scalCentralke } from "@/lib/centralka/ustawienia";

export const dynamic = "force-dynamic";

const moduly = [
  { n: "15a Czas reakcji instalatora", w: true }, { n: "15b Opinie", w: false }, { n: "15c Przeglądy", w: false },
  { n: "15d Wnioski o dotacje", w: false }, { n: "15e Finansowanie", w: false },
  { n: "SMS przy podwyższonym ryzyku", w: false },
];

export default async function Moduly() {
  const g = konfiguracja.godzinyCallCenter.wartosc;
  const baza = bazaDostepna();
  const czas = baza ? await wczytajUstawienia() : null;
  const wpis = baza ? await db().konfiguracja.findUnique({ where: { klucz: KLUCZ_USTAWIEN } }) : null;
  const flagi = baza ? await db().konfiguracja.findMany({ where: { klucz: { in: [KLUCZ_CENTRALKI, KLUCZ_REKLAM, KLUCZ_OFERT] } } }) : [];
  const wart = (k: string) => flagi.find((f) => f.klucz === k)?.wartosc;
  const centralka = scalCentralke(wart(KLUCZ_CENTRALKI));
  const modulyZBazy = [
    { n: "15j Centralka Piecomatu", w: centralka.wlaczony, dodatek: centralka.nagrywanie ? "nagrywanie włączone" : "bez nagrywania", href: "/panel/centralka" },
    { n: "15g Reklamy i partnerzy", w: scalFlage(wart(KLUCZ_REKLAM)).wlaczony, dodatek: null, href: "/panel/kampanie" },
    { n: "15f Oferty dodatkowe", w: scalFlage(wart(KLUCZ_OFERT)).wlaczony, dodatek: null, href: "/panel/oferty" },
  ];
  return (
    <>
      <TytulPanelu tytul="Moduły i przełączniki" opis="Włączanie funkcji opcjonalnych." akcje={<Demo />} />
      {czas && (
        <Sekcja tytul="15a Czas reakcji instalatora" opis="Limit na przyjęcie zapytania. Po jego upływie zapytanie przechodzi do kolejnej firmy z regionu (wg kolejności przydziałów) albo do kolejki ręcznej. Klient nie widzi przekazania.">
          <FormularzCzasu ustawienia={czas} zatwierdzil={wpis?.zatwierdzil ?? null} />
        </Sekcja>
      )}
      {baza && (
        <Sekcja tytul="Moduły z ustawieniami" opis="Przełącznik i parametry każdego modułu są na jego stronie.">
          <ul className="karta divide-y divide-ramka px-5">
            {modulyZBazy.map((m) => (
              <li key={m.n} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <span className="font-semibold">{m.n} <Odznaka rodzaj={m.w ? "ok" : "neutralna"}>{m.w ? "włączony" : "wyłączony"}</Odznaka>{m.dodatek && <span className="ml-2 text-xs text-pomocniczy">{m.dodatek}</span>}</span>
                <Link className="link text-sm" href={m.href}>Ustawienia</Link>
              </li>
            ))}
          </ul>
        </Sekcja>
      )}
      <KomunikatDemo />
      <Sekcja tytul="Moduły">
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
