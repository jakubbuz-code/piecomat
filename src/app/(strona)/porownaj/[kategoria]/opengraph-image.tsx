import { pobierzKatalog } from "@/lib/katalog/serwer";
import { obrazekOg, rozmiarOg, typOg } from "@/lib/og/obrazek";

export const alt = "Porównywarka modeli w Piecomacie";
export const size = rozmiarOg;
export const contentType = typOg;

export default async function Obrazek({ params }: { params: Promise<{ kategoria: string }> }) {
  const { kategoria } = await params;
  const k = (await pobierzKatalog()).kategoria(kategoria);
  return obrazekOg({ nadtytul: "Porównywarka", tytul: k ? `${k.nazwa} – porównaj modele` : "Porównaj modele", cechy: ["Parametry z kart producentów", "Brak danych = do weryfikacji"] });
}
