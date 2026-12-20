import type { Metadata } from "next";
import { StronaPrawna } from "@/components/formularze/StronaPrawna";
import { marka } from "@/config/marka";

export const metadata: Metadata = {
  alternates: { canonical: "/regulamin" },
  title: "Regulamin",
  description: "Regulamin serwisu Piecomat: zasady korzystania z doboru ogrzewania, porównywarek, kalkulatorów i formularzy zapytań o wycenę.",
};

export default function Regulamin() {
  return (
    <StronaPrawna
      tytul="Regulamin serwisu"
      sekcje={[
        { naglowek: "Postanowienia ogólne", opis: `Zasady korzystania z serwisu ${marka.domena}, dane usługodawcy do uzupełnienia.` },
        { naglowek: "Zakres usług", opis: "Dobór źródła ciepła, porównania, szacunek kosztu z montażem i dotacji oraz przekazanie zapytania instalatorom. Wszystkie kwoty są szacunkiem." },
        { naglowek: "Zapytanie i weryfikacja konfiguracji", opis: "Konfiguracja wymaga weryfikacji przez instalatora przed jakąkolwiek płatnością. Wiążąca cena powstaje po weryfikacji." },
        { naglowek: "Rola instalatorów", opis: "Instalatorzy są niezależnymi przedsiębiorcami zarejestrowanymi na platformie. Zasady rejestracji i umowa z Piecomatem są wgrywane i wersjonowane przez administratora." },
        { naglowek: "Dotacje", opis: `Serwis nie składa wniosków o dotację i nie podejmuje decyzji w sprawie dofinansowania. Decyzję podejmuje fundusz. ${marka.zastrzezenie}` },
        { naglowek: "Oferty partnerów i reklamy", opis: "Treści reklamowe i oferty partnerów są oznaczone i nie wpływają na dobór, ranking ani rekomendowanego instalatora." },
        { naglowek: "Reklamacje", opis: "Tryb składania i rozpatrywania reklamacji, do uzupełnienia." },
        { naglowek: "Odpowiedzialność", opis: "Zakres odpowiedzialności usługodawcy, do uzupełnienia." },
        { naglowek: "Zmiany regulaminu", opis: "Sposób informowania o zmianach, do uzupełnienia." },
      ]}
    />
  );
}
