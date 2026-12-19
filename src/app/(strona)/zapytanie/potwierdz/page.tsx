import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { bazaDostepna, db } from "@/lib/db";
import { ostatnieSmsMock } from "@/lib/antyspam/sms";
import { Kontener } from "@/components/ui/Sekcja";
import { Demo } from "@/components/ui/Odznaka";
import { FormularzKodu } from "./Formularz";

export const metadata: Metadata = { title: "Potwierdź zapytanie", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function Potwierdz({ searchParams }: { searchParams: Promise<{ numer?: string }> }) {
  const { numer } = await searchParams;
  if (!numer || !bazaDostepna()) redirect("/zapytanie");
  const z = await db().zapytanie.findUnique({ where: { numer } });
  if (!z || z.status !== "OCZEKUJE_NA_SMS") redirect(`/zapytanie/dziekujemy?numer=${numer}`);
  const koncowka = z.telefon.slice(-3);
  const podglad = process.env.DEMO_MODE === "true" ? ostatnieSmsMock.find((m) => m.telefon === z.telefon) : undefined;
  return (
    <Kontener className="py-12">
      <div className="karta mx-auto max-w-md p-6 md:p-8">
        <h1 className="text-2xl">Potwierdź numer telefonu</h1>
        <p className="mt-2 text-pomocniczy">Wysłaliśmy 6-cyfrowy kod na numer kończący się na {koncowka}. Potwierdzenie chroni instalatorów przed fałszywymi zapytaniami.</p>
        {podglad && (
          <p className="mt-4 rounded-xl border border-dashed border-popiol p-3 text-sm"><Demo /> Podgląd SMS (tylko tryb pokazowy): {podglad.tresc}</p>
        )}
        <div className="mt-6"><FormularzKodu numer={numer} /></div>
      </div>
    </Kontener>
  );
}
