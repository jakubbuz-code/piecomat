import type { Metadata } from "next";
import Link from "next/link";
import { pobierzKatalog } from "@/lib/katalog/serwer";
import { Kontener, NaglowekStrony } from "@/components/ui/Sekcja";
import { Odznaka } from "@/components/ui/Odznaka";
import { Ikona } from "@/components/ui/Ikona";

// Lista kategorii i liczby produktów pochodzą z bazy – renderowanie przy każdym żądaniu (jak pozostałe strony katalogu),
// żeby zmiany kategorii w panelu były widoczne od razu, a build bez bazy nie zapisał danych z kodu na stałe.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Porównywarka źródeł ciepła i urządzeń",
  description: "Porównaj urządzenia tej samej kategorii albo różne technologie ogrzewania dla swojego domu. Ranking nie zależy od reklam.",
};

export default async function Porownaj() {
  const { kategorie, produktyKategorii } = await pobierzKatalog();
  const grupy = [...new Set(kategorie.map((k) => k.grupa))];
  return (
    <>
      <NaglowekStrony nadtytul="Porównywarka" tytul="Porównaj ogrzewanie" opis="Zestaw obok siebie urządzenia z tej samej kategorii albo sprawdź, która technologia jest najlepsza dla Twojego domu. Ranking nie zależy od reklam." />
      <Kontener className="space-y-10 pb-16">
        <Link href="/porownaj/zrodla-ciepla" className="karta flex flex-wrap items-center gap-5 border-granat bg-granat p-6 text-biel transition-shadow hover:shadow-lg md:p-8">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-biel text-granat"><Ikona nazwa="porownaj" className="h-7 w-7" /></span>
          <span className="min-w-60 flex-1">
            <span className="block font-naglowek text-2xl font-extrabold">Porównaj źródła ciepła dla swojego domu</span>
            <span className="mt-1 block text-biel/80">Pompa ciepła, pellet, drewno i gaz: koszt z montażem, koszt roczny i wykres kosztu łącznego w czasie.</span>
          </span>
          <span className="przycisk-drugi border-white">Porównaj technologie<Ikona nazwa="strzalka" /></span>
        </Link>

        {grupy.map((g) => (
          <section key={g}>
            <h2 className="mb-4 text-xl">{g}</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {kategorie.filter((k) => k.grupa === g).map((k) => {
                const ile = produktyKategorii(k.slug).length;
                return (
                  <Link key={k.slug} href={`/porownaj/${k.slug}`} className="karta flex flex-col gap-3 p-5 transition-shadow hover:shadow-md">
                    <span className="flex items-center justify-between">
                      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-biel text-granat"><Ikona nazwa={k.ikona} /></span>
                      <Odznaka rodzaj={k.poziom === "A" ? "neutralna" : "weryfikacja"}>{k.poziom === "A" ? "pełny dobór" : "wycena po kontakcie"}</Odznaka>
                    </span>
                    <span className="font-naglowek text-lg font-extrabold">{k.nazwa}</span>
                    <span className="text-sm text-pomocniczy">{k.opisKrotki}</span>
                    <span className="mt-auto text-sm font-semibold text-pomocniczy">{ile > 0 ? `${ile} ${ile === 1 ? "urządzenie" : "urządzeń"} w bazie` : "baza w uzupełnianiu"}</span>
                  </Link>
                );
              })}
            </div>
          </section>
        ))}

        <p className="text-sm text-pomocniczy">Nie wiesz, od czego zacząć? <Link href="/nie-wiem" className="link">Odpowiedz na 5 pytań</Link> albo <Link href="/dobor" className="link">dobierz ogrzewanie do domu</Link>.</p>
      </Kontener>
    </>
  );
}
