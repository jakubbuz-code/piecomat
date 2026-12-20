import type { Metadata } from "next";
import { NaglowekStrony } from "@/components/ui/Sekcja";
import { Kreator } from "./Kreator";
import { ZdarzenieSciezki } from "@/components/ZdarzenieSciezki";

export const metadata: Metadata = {
  alternates: { canonical: "/dobor" },
  title: "Dobór ogrzewania",
  description: "Odpowiedz na kilka pytań o swój dom, a dobierzemy źródło ciepła i pokażemy zestaw. Każde pytanie ma opcję „nie wiem”, a założenia są jawne.",
};

export default async function Dobor({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const start = Object.fromEntries(Object.entries({ kod: sp.kod, metraz: sp.metraz, rok: sp.rok }).filter(([, v]) => v)) as Record<string, string>;
  return (
    <>
      <NaglowekStrony nadtytul="Dobór ogrzewania" tytul="Opisz swój dom" opis="Maksymalnie 7 pytań. Każde ma opcję „nie wiem”, wtedy przyjmiemy wartość uśrednioną i pokażemy, co założyliśmy." />
      <div className="px-4"><Kreator start={start} /></div>
      <ZdarzenieSciezki etap="START_DOBORU" />
    </>
  );
}
