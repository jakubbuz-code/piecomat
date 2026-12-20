import { poradnik } from "@/lib/tresci/poradniki";
import { obrazekOg, rozmiarOg, typOg } from "@/lib/og/obrazek";

export const alt = "Poradnik Piecomatu";
export const size = rozmiarOg;
export const contentType = typOg;

export default async function Obrazek({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const p = poradnik(slug);
  return obrazekOg({ nadtytul: "Poradnik", tytul: p?.tytul ?? "Poradniki o ogrzewaniu", stopka: "Redakcja Piecomat" });
}
