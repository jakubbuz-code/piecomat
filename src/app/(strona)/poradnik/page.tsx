import type { Metadata } from "next";
import { Kontener, NaglowekStrony, Uwaga } from "@/components/ui/Sekcja";
import { Odznaka } from "@/components/ui/Odznaka";
import { marka } from "@/config/marka";
import { FormularzPoradnika } from "./Formularz";
import { aktualneTresci } from "@/lib/zgody/serwer";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  alternates: { canonical: "/poradnik" },
  title: "Darmowy poradnik o Czystym Powietrzu",
  description: "Podaj adres e-mail, a wyślemy poradnik w PDF o programie Czyste Powietrze i wymianie źródła ciepła. Zapisy programu sprawdź w oficjalnych dokumentach.",
};

export default async function Poradnik() {
  const { marketing_email: zgoda } = await aktualneTresci(["marketing_email"]);
  return (
    <>
      <NaglowekStrony nadtytul="Darmowy poradnik PDF" tytul="Czyste Powietrze krok po kroku" opis="Podaj adres e-mail, a wyślemy poradnik w PDF o programie dopłat do wymiany źródła ciepła." />
      <Kontener className="grid gap-6 pb-10 md:grid-cols-[1fr_1fr]">
        <FormularzPoradnika zgodaMarketing={{ wersja: zgoda.wersja, tresc: zgoda.tresc }} />
        <div className="space-y-4">
          <section className="karta p-5">
            <h2 className="text-lg">Co znajdziesz w środku</h2>
            <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-pomocniczy">
              <li>jak działa program i kto może z niego skorzystać</li>
              <li>jakie dokumenty zwykle trzeba przygotować</li>
              <li>jak przebiega wniosek, od przygotowania do rozliczenia</li>
              <li>na co uważać przy wyborze źródła ciepła i instalatora</li>
            </ul>
            <p className="mt-3 flex items-center gap-2 text-sm text-pomocniczy">Data aktualizacji: <Odznaka rodzaj="weryfikacja">do uzupełnienia</Odznaka></p>
          </section>
          <Uwaga rodzaj="dotacja">Poradnik ma charakter informacyjny. Decyzję o dofinansowaniu podejmuje fundusz. {marka.zastrzezenie}</Uwaga>
        </div>
      </Kontener>
    </>
  );
}
