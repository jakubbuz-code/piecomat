import Link from "next/link";
import { etykietaTerminu } from "@/lib/etykiety";
import { TytulPanelu } from "@/components/panel/Powloka";
import { Odznaka, Demo } from "@/components/ui/Odznaka";
import { Ikona } from "@/components/ui/Ikona";
import { pobierzSesje } from "@/lib/sesja";
import { bazaDostepna } from "@/lib/db";
import { trybDemo } from "@/lib/demo/tryb";
import { ListaZBazy } from "@/components/panel/instalator/ZBazy";
import { zapytania, etykietaStatusu } from "@/lib/demo/operacje";
import { kategoria } from "@/lib/demo/katalog";
import { kwota, kw, dataGodzina } from "@/lib/format";
import { zakladki, licznikCzasu, pozostaloMin, rodzajOdznaki } from "@/components/panel/instalator/pomocnicze";

export default async function SkrzynkaZapytan({ searchParams }: { searchParams: Promise<{ status?: string; odrzucono?: string; stracony?: string }> }) {
  const { status, odrzucono, stracony } = await searchParams;
  const sesja = await pobierzSesje();
  const id = sesja?.instalatorId ?? "i1";
  const moje = zapytania.filter((z) => z.instalatorId === id);
  const aktywna = zakladki.find((z) => z.klucz === status) ?? zakladki[0];
  const lista = moje.filter((z) => !aktywna.statusy || aktywna.statusy.includes(z.status));
  const licz = (st: typeof aktywna.statusy) => (st ? moje.filter((z) => st.includes(z.status)).length : moje.length);

  // Poza trybem demo: tylko prawdziwe zapytania z bazy – bez przykładowych zapytań i odznaki demo (AUD-032).
  if (!trybDemo()) {
    return (
      <>
        <TytulPanelu tytul="Skrzynka zapytań" opis="Zapytania przydzielone do Twojej firmy." />
        {odrzucono && <p role="status" className="mb-6 rounded-xl bg-popiol px-4 py-3 text-sm text-granat">Zapytanie {odrzucono.slice(0, 20)} odrzucone. Nadzór przekaże je dalej.</p>}
        {stracony && <p role="status" className="mb-6 rounded-xl bg-popiol px-4 py-3 text-sm text-granat">Zapytanie {stracony.slice(0, 20)}: zapisano „kontakt stracony”. Zapytanie przekazano dalej.</p>}
        {bazaDostepna() && sesja?.instalatorId ? <ListaZBazy instalatorId={sesja.instalatorId} /> : <p className="karta p-5 text-sm text-pomocniczy">Skrzynka jest dostępna dla kont firm instalatorskich.</p>}
      </>
    );
  }

  return (
    <>
      <TytulPanelu tytul="Skrzynka zapytań" opis="Zapytania przydzielone do Twojej firmy." akcje={<Demo />} />
      {odrzucono && <p role="status" className="mb-6 rounded-xl bg-popiol px-4 py-3 text-sm text-granat">Zapytanie {odrzucono.slice(0, 20)} odrzucone. Nadzór przekaże je dalej.</p>}
      {stracony && <p role="status" className="mb-6 rounded-xl bg-popiol px-4 py-3 text-sm text-granat">Zapytanie {stracony.slice(0, 20)}: zapisano „kontakt stracony”. Zapytanie przekazano dalej.</p>}
      {bazaDostepna() && <ListaZBazy instalatorId={id} />}
      {bazaDostepna() && <h2 className="mb-3 text-lg">Przykładowe zapytania (demo)</h2>}
      <nav aria-label="Statusy zapytań" className="-mx-4 mb-6 flex gap-2 overflow-x-auto px-4 pb-2 md:mx-0 md:px-0">
        {zakladki.map((z) => (
          <Link key={z.klucz} href={z.klucz === "wszystkie" ? "/instalator" : `/instalator?status=${z.klucz}`}
            aria-current={z.klucz === aktywna.klucz ? "page" : undefined}
            className={`shrink-0 rounded-full border px-4 py-2 text-sm font-semibold ${z.klucz === aktywna.klucz ? "border-granat bg-granat text-biel" : "border-popiol bg-white text-granat hover:border-granat/40"}`}>
            {z.etykieta} <span className="opacity-70">({licz(z.statusy)})</span>
          </Link>
        ))}
      </nav>

      {lista.length === 0 ? (
        <div className="karta p-8 text-center text-pomocniczy">Brak zapytań w tej zakładce.</div>
      ) : (
        <ul className="grid gap-4 xl:grid-cols-2">
          {lista.map((z) => {
            const kat = kategoria(z.kategoria);
            const doPrzyjecia = z.status === "przydzielone";
            const pilne = doPrzyjecia && pozostaloMin(z.utworzono) <= 30;
            return (
              <li key={z.id} className="karta p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <Link href={`/instalator/zapytania/${z.id}`} className="font-naglowek text-lg font-extrabold hover:underline">{z.numer}</Link>
                    <p className="text-sm text-pomocniczy">{dataGodzina(z.utworzono)}</p>
                  </div>
                  <Odznaka rodzaj={rodzajOdznaki(z.status)}>{etykietaStatusu[z.status]}</Odznaka>
                </div>
                <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                  <div><dt className="text-pomocniczy">Lokalizacja</dt><dd className="font-semibold">{z.gmina}, pow. {z.powiat}</dd></div>
                  <div><dt className="text-pomocniczy">Kategoria</dt><dd className="font-semibold">{kat?.nazwa ?? z.kategoria}</dd></div>
                  <div><dt className="text-pomocniczy">Moc</dt><dd className="font-semibold">{kw(z.zapotrzebowanieKw)}</dd></div>
                  <div><dt className="text-pomocniczy">Wycena</dt><dd className="font-semibold">{kwota(z.wycenaBrutto)}</dd></div>
                  <div><dt className="text-pomocniczy">Termin inwestycji</dt><dd className="font-semibold">{etykietaTerminu(z.termin)}</dd></div>
                  <div><dt className="text-pomocniczy">Zdjęcia</dt><dd className="flex items-center gap-1 font-semibold"><Ikona nazwa="zdjecie" className="h-4 w-4" /> {z.zdjecia}</dd></div>
                </dl>
                {doPrzyjecia && (
                  <p className={`mt-4 rounded-xl px-3 py-2 text-sm font-semibold ${pilne ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-800"}`}>
                    Czas na przyjęcie: {licznikCzasu(z.utworzono)}
                  </p>
                )}
                {z.status === "wygasle" && (
                  <p className="mt-4 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">Zapytanie wygasło – nie zostało przyjęte w wyznaczonym czasie.</p>
                )}
                <div className="mt-4">
                  <Link href={`/instalator/zapytania/${z.id}`} className={doPrzyjecia ? "przycisk" : "przycisk-drugi"}>
                    {doPrzyjecia ? "Zobacz i przyjmij" : "Szczegóły"} <Ikona nazwa="strzalka" className="h-4 w-4" />
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
