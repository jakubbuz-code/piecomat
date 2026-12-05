import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Kontener, NaglowekStrony, Uwaga } from "@/components/ui/Sekcja";
import { Demo, DoWeryfikacji, Partner } from "@/components/ui/Odznaka";
import { instalator, zapytanie, etykietaStatusu } from "@/lib/demo/operacje";
import { kategoria, produkt } from "@/lib/demo/katalog";
import { kwota, dataGodzina } from "@/lib/format";
import { marka } from "@/config/marka";
import type { StatusZapytania } from "@/lib/typy";
import { AkcjeKlienta } from "./AkcjeKlienta";

export const metadata: Metadata = { title: "Strefa klienta", robots: { index: false, follow: false } };

/** Oś statusów zapytania widoczna dla klienta. */
const os: StatusZapytania[] = ["nowe", "przydzielone", "przyjete", "kontakt", "ogledziny", "oferta", "montaz"];
const etapyWniosku = ["Przygotowanie", "Złożony", "Uzupełnienie", "Umowa", "Rozliczenie"];

function Os({ etapy, aktualny }: { etapy: string[]; aktualny: number }) {
  return (
    <ol className="mt-4 flex flex-col gap-3 md:flex-row md:gap-2">
      {etapy.map((e, i) => (
        <li key={e} className="flex items-center gap-3 md:flex-1 md:flex-col md:items-start md:gap-2">
          <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-naglowek text-xs font-extrabold ${i < aktualny ? "bg-dotacja text-white" : i === aktualny ? "bg-granat text-biel" : "border border-popiol bg-white text-pomocniczy"}`}>{i + 1}</span>
          <span className={`text-sm ${i === aktualny ? "font-semibold" : "text-pomocniczy"}`}>{e}</span>
        </li>
      ))}
    </ol>
  );
}

export default async function StrefaKlienta({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  // Faza A: jedyny token to „demo”. W fazie B token jednorazowy z e-maila, z terminem ważności.
  if (token !== "demo") notFound();
  const z = zapytanie("z1");
  if (!z) notFound();
  const p = z.produkt ? produkt(z.produkt) : null;
  const inst = instalator(z.instalatorId);
  const idx = Math.max(0, os.indexOf(z.status));

  return (
    <>
      <NaglowekStrony nadtytul="Strefa klienta" tytul={`Zapytanie ${z.numer}`} opis={<>Podgląd bez hasła, przez link z e-maila. <Demo /></>} />
      <Kontener className="grid gap-6 pb-10 lg:grid-cols-[1fr_380px]">
        <div className="space-y-5">
          <section className="karta p-5 md:p-6">
            <h2 className="text-lg">Status zapytania</h2>
            <p className="mt-1 text-sm text-pomocniczy">Teraz: <strong className="text-granat">{etykietaStatusu[z.status]}</strong> · złożone {dataGodzina(z.utworzono)}</p>
            <Os etapy={os.map((s) => etykietaStatusu[s])} aktualny={idx} />
          </section>

          <section className="karta p-5 md:p-6">
            <h2 className="text-lg">Weryfikacja konfiguracji</h2>
            <p className="mt-2 text-sm">Przesłane zdjęcia: <strong>{z.zdjecia}</strong>. Instalator sprawdza konfigurację i zatwierdza ją albo zleca oględziny.</p>
            <Os etapy={["Przesłane", "Instalator sprawdza", "Zatwierdzone lub oględziny"]} aktualny={z.zdjecia > 0 ? 1 : 0} />
            <Link href={`/zdjecia?numer=${z.numer}`} className="przycisk-drugi mt-4">Dosyłam kolejne zdjęcia</Link>
          </section>

          <section className="karta border-dotacja/30 p-5 md:p-6">
            <h2 className="text-lg text-dotacja">Wniosek o dotację</h2>
            <Os etapy={etapyWniosku} aktualny={0} />
            <h3 className="mt-5 text-base">Dokumenty</h3>
            <p className="mt-1 text-sm text-pomocniczy">Lista wymaganych dokumentów: <DoWeryfikacji /> do uzupełnienia z dokumentów programu.</p>
            <p className="mt-3 text-xs text-pomocniczy">Pomagamy uporządkować wniosek, ale nie składamy go za Ciebie. Decyzję podejmuje fundusz. {marka.zastrzezenie}</p>
          </section>

          <section className="karta p-5 md:p-6">
            <h2 className="text-lg">Przeglądy</h2>
            <p className="mt-2 text-sm text-pomocniczy">Brak. Pojawią się po montażu urządzenia. Przypomnienie przyjdzie przed terminem, a zapytanie serwisowe powstanie dopiero po Twoim potwierdzeniu.</p>
          </section>

          <section className="karta p-5 md:p-6">
            <h2 className="text-lg">Oferty dodatkowe</h2>
            <div className="mt-3 rounded-2xl border border-ramka p-4">
              <Partner />
              <p className="mt-2 font-semibold">Pellet w abonamencie</p>
              <p className="text-sm text-pomocniczy">Dostawy paliwa przed sezonem. Oferta partnera, nie wpływa na weryfikację ani ocenę urządzeń.</p>
            </div>
          </section>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <section className="karta p-5">
            <p className="text-xs font-semibold tracking-wide text-pomocniczy uppercase">Twój zestaw</p>
            <p className="mt-2 font-semibold">{p ? `${p.producent} ${p.model}` : "Zestaw w trakcie ustalania"}</p>
            <p className="text-sm text-pomocniczy">{kategoria(z.kategoria)?.nazwa ?? z.kategoria}</p>
            <p className="mt-3 flex justify-between text-sm"><span>Wycena*</span><span className="font-semibold">{kwota(z.wycenaBrutto)}</span></p>
            <p className="mt-1 text-xs text-pomocniczy">Cennik: {z.cennik}.</p>
            <p className="mt-2 text-xs text-pomocniczy">* Szacunek. Wiążąca cena po weryfikacji instalatora.</p>
          </section>
          <section className="karta p-5">
            <p className="text-xs font-semibold tracking-wide text-pomocniczy uppercase">Instalator</p>
            <p className="mt-2 font-semibold">{inst ? inst.nazwa : "Dobierzemy instalatora ręcznie"} {inst?.demo && <Demo />}</p>
            {inst && <p className="text-sm text-pomocniczy">{inst.miasto}</p>}
          </section>
          <AkcjeKlienta />
          <Uwaga>Wersja pokazowa: dane są fikcyjne, a zmiany nie są zapisywane.</Uwaga>
        </aside>
      </Kontener>
    </>
  );
}
