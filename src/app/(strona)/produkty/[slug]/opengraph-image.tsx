import { pobierzKatalog } from "@/lib/katalog/serwer";
import { etykietaKlasy } from "@/lib/zestawy";
import { kw } from "@/lib/format";
import { obrazekOg, rozmiarOg, typOg } from "@/lib/og/obrazek";

export const alt = "Karta modelu w Piecomacie";
export const size = rozmiarOg;
export const contentType = typOg;

/** Podgląd karty modelu: nazwa, technologia, moc, klasa i etykieta „demo”. Bez ceny – ceny w sklepach się zmieniają. */
export default async function Obrazek({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const katalog = await pobierzKatalog();
  const p = katalog.produkt(slug);
  if (!p) return obrazekOg({ tytul: "Porównywarka ogrzewania" });
  const k = katalog.kategoria(p.kategoria);
  return obrazekOg({
    nadtytul: k?.nazwa ?? "Karta modelu",
    tytul: `${p.producent} ${p.model}`,
    cechy: [
      `Moc: ${p.mocKw != null ? kw(p.mocKw) : "do weryfikacji"}`,
      ...(p.klasa ? [`Klasa: ${etykietaKlasy[p.klasa]}`] : []),
    ],
    demo: p.demo,
    stopka: "Parametry z karty producenta",
  });
}
