import type { Metadata } from "next";
import Link from "next/link";
import { Kontener, NaglowekStrony } from "@/components/ui/Sekcja";
import { Demo } from "@/components/ui/Odznaka";
import { produkt as produktPoSlugu } from "@/lib/demo/katalog";
import { lokalizacjaZKodu } from "@/lib/demo/regiony";
import { zMontazemOd, etykietaKlasy } from "@/lib/zestawy";
import { cenyPubliczne } from "@/lib/hurtownie/cenyPubliczne";
import { stawkiDoWyceny } from "@/lib/cenniki/serwer";
import { kwota } from "@/lib/format";
import { FormularzZapytania } from "./Formularz";
import { schematyDoDoboru } from "@/lib/silnik/serwer";

export const metadata: Metadata = { title: "Zapytanie o wycenę", robots: { index: false } };

type SP = Record<string, string | string[] | undefined>;
const pierwszy = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const PRZEKAZYWANE = ["kat", "produkt", "wersja", "metraz", "rok", "ocieplenie", "ogrzewanie", "paliwo", "zuzycie", "osoby", "komin", "mb", "przebicia", "grzejniki", "zrodlo", "utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "gclid"];

export default async function Zapytanie({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ukryte: Record<string, string> = {};
  for (const k of PRZEKAZYWANE) { const v = pierwszy(sp[k]).slice(0, 120); if (v) ukryte[k] = v; }
  const kod = pierwszy(sp.kod).slice(0, 6);
  const p = produktPoSlugu(pierwszy(sp.produkt));
  const lok = lokalizacjaZKodu(kod);
  const odKwoty = p && lok ? zMontazemOd(p, lok.wojewodztwo, lok.powiat, await stawkiDoWyceny(lok.wojewodztwo), await schematyDoDoboru(), await cenyPubliczne()) : null;

  return (
    <>
      <NaglowekStrony nadtytul="Zapytanie" tytul="Zamów wycenę od instalatora" opis="Pięć pól i zgody. Instalator z Twojego regionu sprawdzi konfigurację i przygotuje wiążącą ofertę." />
      <Kontener className="grid gap-6 pb-10 lg:grid-cols-[1fr_380px]">
        <FormularzZapytania ukryte={ukryte} kod={kod} />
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
          <div className="karta p-5 text-sm text-pomocniczy">
            <p className="font-semibold text-granat">Co dalej?</p>
            <p className="mt-2">Zadzwonimy w godzinach pracy call center (10:00–18:00, pon–pt). Poza nimi wyślemy SMS, że oddzwonimy. Zdjęcia kotłowni dosłać można po wysłaniu zapytania.</p>
          </div>
        </aside>
      </Kontener>
    </>
  );
}
