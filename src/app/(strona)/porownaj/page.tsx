import type { Metadata } from "next";
import Link from "next/link";
import { pobierzKatalog } from "@/lib/katalog/serwer";
import { Kontener, NaglowekStrony } from "@/components/ui/Sekcja";
import { Demo, Odznaka } from "@/components/ui/Odznaka";
import { Ikona } from "@/components/ui/Ikona";
import { podsumowaniaOfert } from "@/lib/gdzieKupic/serwer";
import { KRYTERIA_RANKINGU, ranking } from "@/lib/porownanie/modele";
import { PasekPorownania } from "@/components/porownaj/Schowek";

// Lista kategorii i liczby produktów pochodzą z bazy – renderowanie przy każdym żądaniu (jak pozostałe strony katalogu),
// żeby zmiany kategorii w panelu były widoczne od razu, a build bez bazy nie zapisał danych z kodu na stałe.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  alternates: { canonical: "/porownaj" },
  title: "Porównywarka źródeł ciepła i urządzeń",
  description: "Porównaj urządzenia tej samej kategorii albo różne technologie ogrzewania dla swojego domu. Ranking nie zależy od reklam.",
};

export default async function Porownaj() {
  const { kategorie, produktyKategorii } = await pobierzKatalog();
  const grupy = [...new Set(kategorie.map((k) => k.grupa))];
  // Rankingi z jawnym kryterium – tylko kategorie, w których są dane do porównania (min. 2 modele z wartością).
  const wszystkie = kategorie.flatMap((k) => produktyKategorii(k.slug));
  const oferty = await podsumowaniaOfert(wszystkie.map((p) => p.slug));
  const rankingi = kategorie.flatMap((k) => KRYTERIA_RANKINGU.map((kr) => ({ k, kr, lista: ranking(produktyKategorii(k.slug), kr.klucz, oferty, 3) }))).filter((r) => r.lista.length >= 2 && new Set(r.lista.map((x) => x.wartosc)).size > 1); // sam remis nic nie mówi
  return (
    <>
      <NaglowekStrony nadtytul="Porównywarka" tytul="Porównaj ogrzewanie" opis="Zestaw obok siebie urządzenia z tej samej kategorii albo sprawdź, która technologia jest najlepsza dla Twojego domu. Kolejność nie zależy od reklam ani prowizji." />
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

        {rankingi.length > 0 && (
          <section aria-labelledby="h-rankingi" className="space-y-4">
            <div>
              <h2 id="h-rankingi" className="text-2xl">Rankingi z jawnym kryterium</h2>
              <p className="mt-1 max-w-2xl text-sm text-pomocniczy">Każdy ranking ma jedno kryterium z danych (karta producenta albo liczba aktualnych ofert) – bez ocen „na oko” i bez wpływu reklam. <Link href="/jak-zarabiamy#kolejnosc" className="link">Jak ustalamy kolejność</Link></p>
            </div>
            <div className="-mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-2 md:mx-0 md:grid md:grid-cols-2 md:overflow-visible md:px-0 lg:grid-cols-3">
              {rankingi.map(({ k, kr, lista }) => (
                <div key={`${k.slug}-${kr.klucz}`} className="karta w-[85%] shrink-0 snap-start p-5 md:w-auto">
                  <p className="text-xs font-semibold tracking-wide text-pomocniczy uppercase">{k.nazwa}</p>
                  <h3 className="mt-1 text-lg">{kr.tytul}</h3>
                  <ol className="mt-3 space-y-2">
                    {lista.map(({ p, wartosc }, i) => (
                      <li key={p.slug} className="flex items-baseline gap-3 text-sm">
                        <span className="font-naglowek text-lg font-extrabold text-zar">{i + 1}.</span>
                        <span className="min-w-0 flex-1"><Link href={`/produkty/${p.slug}`} className="font-semibold hover:underline">{p.producent} {p.model}</Link> {p.demo && <Demo />}<span className="block text-pomocniczy">{wartosc}</span></span>
                      </li>
                    ))}
                  </ol>
                  <p className="mt-3 text-xs text-pomocniczy">Kryterium: {kr.opis}</p>
                  <Link href={`/porownaj/${k.slug}?sort=${kr.klucz}`} className="link mt-2 inline-block text-sm">Pełna lista</Link>
                </div>
              ))}
            </div>
          </section>
        )}

        <p className="text-sm text-pomocniczy">Nie wiesz, od czego zacząć? <Link href="/nie-wiem" className="link">Odpowiedz na 5 pytań</Link> albo <Link href="/dobor" className="link">dobierz ogrzewanie do domu</Link>.</p>
      </Kontener>
      <PasekPorownania />
    </>
  );
}
