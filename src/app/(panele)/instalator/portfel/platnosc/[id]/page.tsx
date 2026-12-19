import Link from "next/link";
import { notFound } from "next/navigation";
import { TytulPanelu } from "@/components/panel/Powloka";
import { FormularzAkcji } from "@/components/panel/portfel/FormularzAkcji";
import { ETYKIETY_PLATNOSCI } from "@/components/panel/portfel/Wspolne";
import { bazaDostepna, db } from "@/lib/db";
import { wymagajRoli } from "@/lib/sesja";
import { zlote } from "@/lib/portfel/ustawienia";
import { atrapaPlatnosciDozwolona, BRAK_OPERATORA } from "@/lib/portfel/tryb";
import { anuluj, zaplacTestowo } from "../../akcje";

export const dynamic = "force-dynamic";

/** Atrapa bramki płatności (tryb testowy). Prawdziwy operator płatności zostanie wybrany później. */
export default async function PlatnoscTestowa({ params }: { params: Promise<{ id: string }> }) {
  const s = await wymagajRoli("instalator");
  if (!bazaDostepna()) notFound();
  const { id } = await params;
  const p = await db().platnoscPortfela.findUnique({ where: { id } });
  if (!p || p.instalatorId !== s.instalatorId) notFound();
  return (
    <>
      <TytulPanelu tytul="Płatność testowa" opis="Atrapa operatora płatności – żadne pieniądze nie są pobierane." />
      <div className="karta max-w-lg space-y-4 border-2 border-dashed border-amber-300 p-6">
        <p className="text-sm font-semibold tracking-wide text-amber-800 uppercase">Tryb testowy · atrapa</p>
        <p>Doładowanie portfela: <strong className="text-2xl">{zlote(p.kwotaGrosze)}</strong></p>
        <p className="text-sm text-pomocniczy">Status: {ETYKIETY_PLATNOSCI[p.status]}</p>
        {p.status === "OCZEKUJE" && !atrapaPlatnosciDozwolona() ? (
          <div className="space-y-3"><p className="text-sm font-semibold text-red-700">{BRAK_OPERATORA}</p>
            <FormularzAkcji akcja={anuluj.bind(null, p.id)} przycisk="Anuluj płatność" drugi className="" /></div>
        ) : p.status === "OCZEKUJE" ? (
          <div className="flex flex-wrap gap-3">
            <FormularzAkcji akcja={zaplacTestowo.bind(null, p.id)} przycisk="Zapłać (test)" className="" />
            <FormularzAkcji akcja={anuluj.bind(null, p.id)} przycisk="Anuluj" drugi className="" />
          </div>
        ) : <Link className="link" href="/instalator/portfel">Wróć do portfela</Link>}
      </div>
    </>
  );
}
