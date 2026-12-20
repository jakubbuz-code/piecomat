import { obrazekOg } from "@/lib/og/obrazek";
import { zakresDoObrazka } from "@/lib/og/dobor";

/** Obrazek podglądu wyniku doboru. Zakres mocy z adresu tylko po walidacji; bez danych osobowych i adresu domu. */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const z = zakresDoObrazka(u.searchParams.get("od"), u.searchParams.get("do"));
  const obrazek = await obrazekOg({
    nadtytul: "Wynik doboru ogrzewania",
    tytul: z ? `Zapotrzebowanie na moc: ok. ${z[0]}–${z[1]} kW` : "Sprawdź, jakiej mocy ogrzewania potrzebuje Twój dom",
    cechy: z ? ["Szacunek – wiążącą moc ustala instalator"] : ["Dobór w kilka minut", "Koszt z montażem"],
    stopka: "Zrób własny dobór na piecomat.pl/dobor",
  });
  obrazek.headers.set("Cache-Control", "public, max-age=86400");
  return obrazek;
}
