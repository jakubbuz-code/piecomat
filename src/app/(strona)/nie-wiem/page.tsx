import type { Metadata } from "next";
import { NaglowekStrony, Kontener } from "@/components/ui/Sekcja";
import { Ankieta } from "@/components/porownaj/Ankieta";

export const metadata: Metadata = {
  alternates: { canonical: "/nie-wiem" },
  title: "Nie wiem, co wybrać",
  description: "Odpowiedz na pięć pytań, a podpowiemy, które rodzaje ogrzewania warto sprawdzić w pierwszej kolejności. To wskazówka do doboru, nie wycena.",
};

export default function NieWiem() {
  return (
    <>
      <NaglowekStrony nadtytul="Ankieta" tytul="Nie wiem, co wybrać" opis="Odpowiedz na pięć pytań. Podpowiemy, które rodzaje ogrzewania warto sprawdzić w pierwszej kolejności." />
      <Kontener className="pb-16"><Ankieta /></Kontener>
    </>
  );
}
