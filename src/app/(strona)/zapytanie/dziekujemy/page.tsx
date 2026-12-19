import type { Metadata } from "next";
import Link from "next/link";
import { Kontener, NaglowekStrony, Uwaga } from "@/components/ui/Sekcja";
import { Ikona } from "@/components/ui/Ikona";
import { Demo } from "@/components/ui/Odznaka";
import { ZdarzenieAnalityki } from "@/components/Analityka";
import { trybDemo } from "@/lib/demo/tryb";
import { sciezkaStrefyZTokenuZdjec } from "@/lib/strefa/link";
import { bazaDostepna } from "@/lib/db";
import { wczytajUstawienia } from "@/lib/czasReakcji/serwer";
import type { UstawieniaCzasuReakcji } from "@/lib/czasReakcji/termin";
import { etykietaPory } from "@/components/formularze/walidacjaZapytania";
import { opisCzasuReakcji } from "./czasReakcji";

export const metadata: Metadata = { title: "Dziękujemy – oględziny wstępnie umówione", robots: { index: false }, referrer: "no-referrer" };

async function ustawieniaCzasu(): Promise<UstawieniaCzasuReakcji | null> {
  if (!bazaDostepna()) return null;
  try { return await wczytajUstawienia(); } catch { return null; }
}

export default async function Dziekujemy({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const surowy = Array.isArray(sp.numer) ? sp.numer[0] : sp.numer;
  const numer = surowy && /^PCM-[A-Z0-9-]{3,24}$/.test(surowy) ? surowy : null;
  const tSurowy = Array.isArray(sp.t) ? sp.t[0] : sp.t;
  const t = tSurowy && /^[\w-]+\.[\w-]+\.[\w-]+$/.test(tSurowy) && tSurowy.length < 1000 ? tSurowy : null;
  const demo = !numer || numer.startsWith("PCM-DEMO");
  // Strefa klienta: prawdziwy link z tokenu zapytania; strefa pokazowa tylko w trybie demo (AUD-031).
  const strefa = t && bazaDostepna() ? await sciezkaStrefyZTokenuZdjec(t).catch(() => null) : null;
  const pora = etykietaPory(Array.isArray(sp.pora) ? sp.pora[0] : sp.pora);
  const czas = opisCzasuReakcji(await ustawieniaCzasu());

  return (
    <>
      <NaglowekStrony nadtytul="Zapytanie przyjęte" tytul="Dziękujemy – oględziny wstępnie umówione" opis={pora ? `Instalator albo nasz konsultant odezwie się w wybranej porze: ${pora.e.toLowerCase()} (${pora.o}).` : "Instalator albo nasz konsultant odezwie się w wybranej przez Ciebie porze."} />
      <Kontener className="max-w-3xl space-y-5 pb-10">
        <div className="karta flex flex-wrap items-end justify-between gap-3 p-5 md:p-6">
          <div>
            <p className="text-sm font-semibold text-pomocniczy">Numer zapytania {numer?.startsWith("PCM-DEMO") && <Demo />}</p>
            <p className="mt-1 font-naglowek text-3xl font-extrabold">{numer ?? "brak numeru"}</p>
          </div>
          <p className="text-sm text-pomocniczy">Podaj go, jeśli będziesz do nas pisać.</p>
          {sp.duplikat && <p className="w-full text-sm text-pomocniczy">Mamy już Twoje zapytanie z tym numerem telefonu. Nie wysyłamy go drugi raz – instalator odezwie się w sprawie powyższego numeru.</p>}
        </div>

        <section className="karta p-5 md:p-6" aria-labelledby="co-dalej">
          <h2 id="co-dalej" className="text-xl">Co się stanie dalej</h2>
          <ol className="mt-4 space-y-4">
            <li className="flex gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-granat font-semibold text-biel">1</span>
              <div><p className="font-semibold">Teraz: przekazujemy zapytanie jednemu instalatorowi</p><p className="text-sm text-pomocniczy">Instalator z Twojego powiatu dostaje dane domu i wybraną porę kontaktu. Nikt inny nie dostaje Twojego numeru.</p></div>
            </li>
            <li className="flex gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-granat font-semibold text-biel">2</span>
              <div><p className="font-semibold">{czas ? `W ciągu ${czas.limit}: instalator przyjmuje zapytanie` : "Instalator przyjmuje zapytanie"}</p><p className="text-sm text-pomocniczy">{czas ? `Czas liczymy w godzinach pracy (${czas.godziny}).` : "Czas na przyjęcie zapytania: do weryfikacji."}</p></div>
            </li>
            <li className="flex gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-granat font-semibold text-biel">3</span>
              <div><p className="font-semibold">Telefon w wybranej porze{pora ? ` (${pora.o})` : ""}</p><p className="text-sm text-pomocniczy">Instalator albo nasz konsultant umawia termin bezpłatnych oględzin. Na miejscu potwierdza moc, zestaw i cenę – decyzja należy do Ciebie.</p></div>
            </li>
          </ol>
          <div className="mt-5 rounded-2xl border border-dotacja/25 bg-dotacja/5 p-4">
            <p className="flex items-start gap-2.5 font-semibold text-granat"><Ikona nazwa="tarcza" className="mt-0.5 h-5 w-5 shrink-0 text-dotacja" /> Gwarancja kontaktu</p>
            <p className="mt-1 text-sm text-granat">
              {czas
                ? <>Jeśli instalator nie przyjmie zapytania w ciągu {czas.limit} (w godzinach pracy: {czas.godziny}), automatycznie przydzielimy innego instalatora z Twojego regionu{czas.przekazania ? ` (do ${czas.przekazania} razy)` : ""}. Nie musisz nic robić.</>
                : <>Jeśli instalator nie odezwie się na czas, przydzielimy innego. Czas na odpowiedź: do weryfikacji.</>}
            </p>
          </div>
        </section>

        <section className="karta p-5 md:p-6">
          <h2 className="text-lg">Skróć oględziny – dodaj 3 zdjęcia</h2>
          <p className="mt-1 text-sm text-pomocniczy">Kotłownia, komin i tabliczka znamionowa starego kotła. Instalator przyjedzie przygotowany, a wycena będzie bez niespodzianek.</p>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row">
            <Link href={t ? `/zdjecia?t=${t}` : `/zdjecia${numer ? `?numer=${numer}` : ""}`} className="przycisk"><Ikona nazwa="zdjecie" className="h-5 w-5" /> Dodaj zdjęcia</Link>
            {strefa ? <Link href={strefa} className="przycisk-drugi">Twoja strefa klienta</Link>
              : trybDemo() ? <Link href="/strefa-klienta/demo" className="przycisk-drugi">Zobacz strefę klienta <Demo /></Link> : null}
          </div>
          {t && <p className="mt-3 text-sm text-pomocniczy">Link do zdjęć jest ważny 30 dni. Jeśli podałeś e-mail, wysłaliśmy go też w potwierdzeniu.</p>}
        </section>
        {!demo && !sp.duplikat && <ZdarzenieAnalityki etap="ZAPYTANIE" />}
        {demo && <Uwaga>Wersja pokazowa: zapytanie nie zostało zapisane ani przekazane żadnemu instalatorowi.</Uwaga>}
      </Kontener>
    </>
  );
}
