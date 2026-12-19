import type { Metadata } from "next";
import Link from "next/link";
import { Kontener } from "@/components/ui/Sekcja";
import { Odznaka } from "@/components/ui/Odznaka";
import { Czat } from "@/components/asystent/Czat";
import { trybModelu } from "@/lib/asystent/model";

export const metadata: Metadata = {
  title: "Asystent – zapytaj o Czyste Powietrze i ogrzewanie",
  description: "Asystent Piecomatu odpowiada na pytania o ogrzewanie domu i program Czyste Powietrze wyłącznie na podstawie zweryfikowanej bazy wiedzy, zawsze ze źródłem.",
  alternates: { canonical: "/asystent" },
};

export const dynamic = "force-dynamic";

export default async function StronaAsystenta({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const { q } = await searchParams;
  const poczatkowe = (Array.isArray(q) ? q[0] : q ?? "").slice(0, 500);
  const zModelem = trybModelu();
  return (
    <Kontener className="max-w-3xl pt-4 md:pt-8">
      <div className="pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl leading-tight md:text-4xl">Zapytaj o Czyste Powietrze i ogrzewanie</h1>
        </div>
        <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-pomocniczy">
          <Odznaka rodzaj="ok">tylko zweryfikowane dane</Odznaka>
          <span>Odpowiedzi z <Link href="/faq" className="link">FAQ</Link>, <Link href="/poradniki" className="link">poradników</Link> i <Link href="/dotacje" className="link">danych o dotacjach</Link>{zModelem ? ", ułożone przez model AI" : ""}.</span>
        </p>
      </div>
      <Czat poczatkowe={poczatkowe} trybModelu={zModelem} />
    </Kontener>
  );
}
