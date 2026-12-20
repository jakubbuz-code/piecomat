import type { Metadata } from "next";
import Link from "next/link";
import { Kontener, NaglowekStrony } from "@/components/ui/Sekcja";
import { Odznaka } from "@/components/ui/Odznaka";
import { poradniki } from "@/lib/tresci/poradniki";

export const metadata: Metadata = {
  alternates: { canonical: "/poradniki" },
  title: "Poradniki",
  description: "Krótkie, rzeczowe poradniki o doborze ogrzewania domu, od mocy źródła ciepła po wybór między pompą a kotłem. Treści bez reklam udających porady.",
};

export default function Poradniki() {
  return (
    <>
      <NaglowekStrony nadtytul="Poradniki" tytul="Wiedza, zanim wybierzesz ogrzewanie" opis="Krótkie, rzeczowe teksty bez reklam udających porady." />
      <Kontener className="pb-10">
        <div className="grid gap-4 md:grid-cols-3">
          {poradniki.map((p) => (
            <Link key={p.slug} href={`/poradniki/${p.slug}`} className="karta flex flex-col gap-3 p-5 transition hover:-translate-y-0.5 hover:border-granat">
              {p.status !== "zaakceptowany" && <Odznaka rodzaj="weryfikacja">{p.status}</Odznaka>}
              <h2 className="text-xl">{p.tytul}</h2>
              <p className="text-sm text-pomocniczy">{p.opis}</p>
              <span className="link mt-auto text-sm">Czytaj</span>
            </Link>
          ))}
        </div>
        <p className="mt-8 text-sm text-pomocniczy">Szukasz poradnika o dotacjach? <Link href="/poradnik" className="link">Pobierz darmowy poradnik PDF</Link>.</p>
      </Kontener>
    </>
  );
}
