import type { Metadata } from "next";
import Link from "next/link";
import { pobierzKatalog } from "@/lib/katalog/serwer";
import { lokalizacja } from "@/lib/regiony/serwer";
import { zMontazemOd } from "@/lib/zestawy";
import { stawkiDoWyceny } from "@/lib/cenniki/serwer";
import { schematyDoDoboru } from "@/lib/silnik/serwer";
import { podsumowaniaOfert } from "@/lib/gdzieKupic/serwer";
import { kwota } from "@/lib/format";
import { MAKS_POROWNANIA, podobneModele, slugiZParametru, zbudujPorownanie, adresPorownania } from "@/lib/porownanie/modele";
import type { Produkt } from "@/lib/typy";
import { Kontener, NaglowekStrony, Uwaga } from "@/components/ui/Sekcja";
import { Demo } from "@/components/ui/Odznaka";
import { param, type SP } from "@/components/porownaj/pomocnicze";
import { TabelaPorownania, type KolumnaPorownania } from "@/components/porownaj/TabelaPorownania";
import { PasekPorownania, UstawSchowek } from "@/components/porownaj/Schowek";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  alternates: { canonical: "/porownaj/modele" },
  title: "Porównanie modeli obok siebie",
  description: "Porównaj do 4 modeli tej samej kategorii: moc, efektywność, hałas, ceny w sklepach i dotacja. Brak danych oznaczamy „do weryfikacji”.",
  // Dowolne zestawy modeli w adresie – nie indeksujemy (treść powiela karty produktów).
  robots: { index: false, follow: true },
};

export default async function PorownanieModeli({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const katalog = await pobierzKatalog();
  const zadane = slugiZParametru(param(sp, "m"));
  const znalezione = zadane.map((s) => katalog.produkt(s)).filter((p): p is Produkt => !!p);
  const kategoriaSlug = znalezione[0]?.kategoria ?? null;
  const k = kategoriaSlug ? katalog.kategoria(kategoriaSlug) : undefined;
  const produkty = znalezione.filter((p) => p.kategoria === kategoriaSlug);
  const innaKategoria = znalezione.filter((p) => p.kategoria !== kategoriaSlug);
  const nieznane = zadane.length - znalezione.length;

  if (produkty.length < 2) {
    const propozycje = produkty[0] ? podobneModele(produkty[0], katalog.produkty, 3) : [];
    return (
      <>
        <NaglowekStrony nadtytul="Porównanie modeli" tytul="Wybierz co najmniej 2 modele" opis="Porównujemy obok siebie do 4 modeli z tej samej kategorii. Dodaj je przyciskiem „Dodaj do porównania” na liście lub karcie modelu." />
        <Kontener className="space-y-6 pb-24">
          {nieznane > 0 && <Uwaga rodzaj="ostrzezenie">Części modeli z linku nie ma już w bazie.</Uwaga>}
          {produkty[0] && propozycje.length > 0 && (
            <div className="karta p-5">
              <p className="font-semibold">Porównaj {produkty[0].producent} {produkty[0].model} z:</p>
              <ul className="mt-3 flex flex-wrap gap-2">
                {propozycje.map((p) => <li key={p.slug}><Link href={adresPorownania([produkty[0].slug, p.slug])} className="przycisk-drugi min-h-11 text-sm">{p.producent} {p.model}</Link></li>)}
              </ul>
            </div>
          )}
          <Link href={k ? `/porownaj/${k.slug}` : "/porownaj"} className="przycisk">{k ? `Wybierz z listy: ${k.nazwa}` : "Przejdź do porównywarki"}</Link>
        </Kontener>
        <PasekPorownania />
      </>
    );
  }

  const kod = param(sp, "kod");
  const lok = await lokalizacja(kod);
  let zMontazem: Record<string, number | null> | undefined;
  if (lok) {
    const [stawki, schematy] = await Promise.all([stawkiDoWyceny(lok.wojewodztwo), schematyDoDoboru()]);
    zMontazem = Object.fromEntries(produkty.map((p) => [p.slug, zMontazemOd(p, lok.wojewodztwo, lok.powiat, stawki, schematy, katalog)]));
  }
  const oferty = await podsumowaniaOfert(produkty.map((p) => p.slug));
  const grupy = zbudujPorownanie({ produkty, atrybuty: katalog.atrybutyKategorii[kategoriaSlug!] ?? [], oferty, zMontazem });
  const kolumny: KolumnaPorownania[] = produkty.map((p) => ({
    slug: p.slug, producent: p.producent, model: p.model, demo: p.demo, kategoria: p.kategoria,
    odCeny: oferty[p.slug] ? kwota(oferty[p.slug]!.od) : null,
  }));
  const demo = produkty.some((p) => p.demo) || Object.values(oferty).some((o) => o?.demo);
  const linkDodaj = produkty.length < MAKS_POROWNANIA && k ? `/porownaj/${k.slug}?porownaj=${produkty.map((p) => p.slug).join(",")}` : null;
  const nazwy = produkty.map((p) => `${p.producent} ${p.model}`);

  return (
    <>
      <UstawSchowek pozycje={produkty.map((p) => ({ slug: p.slug, nazwa: `${p.producent} ${p.model}`, kategoria: p.kategoria }))} />
      <NaglowekStrony
        nadtytul={k ? `Porównanie: ${k.nazwa}` : "Porównanie modeli"}
        tytul={nazwy.length === 2 ? `${nazwy[0]} czy ${nazwy[1]}?` : `Porównanie ${produkty.length} modeli`}
        opis={<>Parametry z kart producentów i aktualne ceny sklepów obok siebie. {demo && <Demo />}</>}
      />
      <Kontener className="space-y-6 pb-16">
        {innaKategoria.length > 0 && <Uwaga rodzaj="ostrzezenie">Pominęliśmy {innaKategoria.map((p) => `${p.producent} ${p.model}`).join(", ")} – porównujemy tylko modele z tej samej kategorii.</Uwaga>}
        {nieznane > 0 && <Uwaga rodzaj="ostrzezenie">Części modeli z linku nie ma już w bazie.</Uwaga>}

        {!lok && (
          <form method="get" className="print:hidden">
            <input type="hidden" name="m" value={produkty.map((p) => p.slug).join(",")} />
            <label htmlFor="kod" className="etykieta">Kod pocztowy – pokaż cenę z montażem</label>
            <div className="flex gap-2">
              <input id="kod" name="kod" className="pole w-40" inputMode="numeric" pattern="\d{2}-\d{3}" placeholder="np. 32-020" defaultValue={kod} autoComplete="postal-code" />
              <button type="submit" className="przycisk-drugi">Pokaż</button>
            </div>
            {kod && <p className="w-full text-xs text-red-700">Nieprawidłowy kod pocztowy (format 00-000).</p>}
          </form>
        )}
        {lok && <p className="text-sm text-pomocniczy">Ceny z montażem dla: {lok.gmina}, pow. {lok.powiat}. <Link href={adresPorownania(produkty.map((p) => p.slug))} className="link">zmień</Link></p>}

        <TabelaPorownania grupy={grupy} kolumny={kolumny} kod={lok ? kod : ""} linkDodaj={linkDodaj} />

        <section className="grid gap-4 md:grid-cols-2 print:hidden" aria-label="Co dalej">
          <div className="karta p-5">
            <p className="text-xs font-semibold tracking-wide text-pomocniczy uppercase">Kupujesz samo urządzenie?</p>
            <p className="mt-1 text-sm">Ceny i dostępność w sklepach partnerskich znajdziesz na karcie każdego modelu („Gdzie kupić”). To linki partnerskie – sortujemy je wyłącznie po cenie.</p>
          </div>
          <div className="rounded-karta border-2 border-plomien/30 bg-plomien/5 p-5">
            <p className="text-xs font-semibold tracking-wide text-zar uppercase">Montaż z instalatorem</p>
            <p className="mt-1 text-sm">Nie wiesz, który wybrać? Instalator z Twojego powiatu sprawdzi dom i przygotuje wycenę z montażem. Twoje zapytanie trafia do jednej firmy.</p>
            <Link href={`/zapytanie?kat=${kategoriaSlug}${lok ? `&kod=${encodeURIComponent(kod)}` : ""}`} className="przycisk mt-3">Zapytaj o montaż</Link>
          </div>
        </section>
        <p className="text-xs text-pomocniczy">Kolejność kolumn = kolejność dodania. Nic tu nie zależy od reklam ani prowizji. <Link href="/jak-zarabiamy" className="link">Jak zarabiamy</Link></p>
      </Kontener>
    </>
  );
}
