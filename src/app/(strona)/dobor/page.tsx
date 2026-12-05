import type { Metadata } from "next";
import { NaglowekStrony } from "@/components/ui/Sekcja";
import { Kreator } from "./Kreator";

export const metadata: Metadata = { title: "Dobór ogrzewania", description: "Dobierz źródło ciepła do swojego domu w kilka minut." };

export default async function Dobor({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const start = Object.fromEntries(Object.entries({ kod: sp.kod, metraz: sp.metraz, rok: sp.rok }).filter(([, v]) => v)) as Record<string, string>;
  return (
    <>
      <NaglowekStrony nadtytul="Dobór ogrzewania" tytul="Opisz swój dom" opis="Maksymalnie 7 pytań. Każde ma opcję „nie wiem”, wtedy przyjmiemy wartość uśrednioną i pokażemy, co założyliśmy." />
      <div className="px-4"><Kreator start={start} /></div>
    </>
  );
}
