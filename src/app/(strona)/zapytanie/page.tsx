import type { Metadata } from "next";
import Link from "next/link";
import { Kontener, NaglowekStrony } from "@/components/ui/Sekcja";
import { Demo } from "@/components/ui/Odznaka";
import { pobierzKatalog } from "@/lib/katalog/serwer";
import { lokalizacja } from "@/lib/regiony/serwer";
import { zMontazemOd, etykietaKlasy } from "@/lib/zestawy";
import { stawkiDoWyceny } from "@/lib/cenniki/serwer";
import { kwota } from "@/lib/format";
import { FormularzZapytania } from "./Formularz";
import { aktualneTresci } from "@/lib/zgody/serwer";
import { ZGODY_ZAPYTANIA } from "./zgody";
import { schematyDoDoboru } from "@/lib/silnik/serwer";
import { bazaDostepna } from "@/lib/db";

export const metadata: Metadata = { title: "Zapytanie o wycenę", robots: { index: false } };

type SP = Record<string, string | string[] | undefined>;
const pierwszy = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const PRZEKAZYWANE = ["typ", "kat", "produkt", "wersja", "metraz", "rok", "ocieplenie", "ogrzewanie", "paliwo", "zuzycie", "osoby", "komin", "mb", "przebicia", "grzejniki", "zrodlo", "utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "gclid", "porownanie", "lata", "cena_prad", "cena_pellet", "cena_drewno", "cena_gaz", "cena_wegiel", "cena_olej"];

export default async function Zapytanie({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ukryte: Record<string, string> = {};
  for (const k of PRZEKAZYWANE) { const v = pierwszy(sp[k]).slice(0, 120); if (v) ukryte[k] = v; }
  const kod = pierwszy(sp.kod).slice(0, 6);
  const katalog = await pobierzKatalog();
  const p = katalog.produkt(pierwszy(sp.produkt));
  const lok = await lokalizacja(kod);
  const tresci = await aktualneTresci([...ZGODY_ZAPYTANIA]);
  const odKwoty = p && lok ? zMontazemOd(p, lok.wojewodztwo, lok.powiat, await stawkiDoWyceny(lok.wojewodztwo), await schematyDoDoboru(), katalog) : null;

  return (
    <>
      <NaglowekStrony nadtytul="Zapytanie" tytul="Zamów wycenę od instalatora" opis="Pięć pól i zgody. Instalator z Twojego regionu sprawdzi konfigurację i przygotuje wiążącą ofertę." />
      <Kontener className="grid gap-6 pb-10 lg:grid-cols-[1fr_380px]">
        <FormularzZapytania ukryte={ukryte} kod={kod} pokazowy={!bazaDostepna()} tresci={Object.fromEntries(Object.entries(tresci).map(([k, v]) => [k, { wersja: v.wersja, tresc: v.tresc }]))} />
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          {p ? (
            <div className="karta p-5">
              <p className="text-xs font-semibold tracking-wide text-pomocniczy uppercase">Twój zestaw</p>
              <p className="mt-2 font-semibold">{p.producent} {p.model} {p.demo && <Demo />}</p>
              <p className="text-sm text-pomocniczy">{p.mocKw != null ? `Moc ${p.mocKw} kW` : "Moc: do weryfikacji"}{p.klasa ? ` · ${etykietaKlasy[p.klasa]}` : ""}</p>
              <p className="mt-3 flex justify-between text-sm"><span>Z montażem od*</span><span className="font-semibold">{kwota(odKwoty)}</span></p>
              <p className="mt-2 text-xs text-pomocniczy">* Szacunek. Wiążąca cena po weryfikacji instalatora.</p>
            </div>
          ) : (
            <div className="karta p-5 text-sm text-pomocniczy">Nie wybrano zestawu. Możesz wysłać zapytanie bez niego albo <Link href="/dobor" className="link">dobrać ogrzewanie</Link>.</div>
          )}
          {ukryte.porownanie === "1" && <div className="karta p-5 text-sm"><p className="font-semibold">Porównanie źródeł ciepła</p><p className="mt-1 text-pomocniczy">Dołączymy je do zapytania jako PDF – instalator zobaczy te same założenia.</p></div>}
          <div className="karta p-5 text-sm text-pomocniczy">
            <p className="font-semibold text-granat">Co dalej?</p>
            <p className="mt-2">Zadzwonimy w godzinach pracy call center (10:00–18:00, pon–pt). Poza nimi wyślemy SMS, że oddzwonimy. Zdjęcia kotłowni dosłać można po wysłaniu zapytania.</p>
          </div>
        </aside>
      </Kontener>
    </>
  );
}
