import { obrazekOg, rozmiarOg, typOg } from "@/lib/og/obrazek";
import { marka } from "@/config/marka";

export const alt = `${marka.nazwa} – ${marka.haslo}`;
export const size = rozmiarOg;
export const contentType = typOg;

export default async function Obrazek() {
  return obrazekOg({
    nadtytul: "Dobór ogrzewania dla domu",
    tytul: "Dobierz ogrzewanie, porównaj źródła ciepła i policz koszt z montażem",
    cechy: ["Pompy ciepła", "Kotły na pellet", "Gaz", "Szacunek dotacji"],
  });
}
