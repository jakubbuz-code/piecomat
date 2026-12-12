import type { Metadata } from "next";
import Link from "next/link";
import { Kontener, NaglowekStrony, Uwaga } from "@/components/ui/Sekcja";
import { Ikona } from "@/components/ui/Ikona";
import { Demo } from "@/components/ui/Odznaka";
import { konfiguracja } from "@/lib/konfiguracja";
import { ZdarzenieAnalityki } from "@/components/Analityka";
import { trybDemo } from "@/lib/demo/tryb";
import { bazaDostepna } from "@/lib/db";
import { sciezkaStrefyZTokenuZdjec } from "@/lib/strefa/link";

export const metadata: Metadata = { title: "Dziękujemy za zapytanie", robots: { index: false }, referrer: "no-referrer" };

export default async function Dziekujemy({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const surowy = Array.isArray(sp.numer) ? sp.numer[0] : sp.numer;
  const numer = surowy && /^PCM-[A-Z0-9-]{3,24}$/.test(surowy) ? surowy : null;
  const tSurowy = Array.isArray(sp.t) ? sp.t[0] : sp.t;
  const t = tSurowy && /^[\w-]+\.[\w-]+\.[\w-]+$/.test(tSurowy) && tSurowy.length < 1000 ? tSurowy : null;
  const demo = !numer || numer.startsWith("PCM-DEMO");
  const g = konfiguracja.godzinyCallCenter.wartosc;
  // Strefa klienta: prawdziwy link z tokenu zapytania; strefa pokazowa tylko w trybie demo (AUD-031).
  const strefa = t && bazaDostepna() ? await sciezkaStrefyZTokenuZdjec(t).catch(() => null) : null;
  return (
    <>
      <NaglowekStrony nadtytul="Zapytanie przyjęte" tytul="Dziękujemy, mamy Twoje zapytanie" />
      <Kontener className="max-w-3xl space-y-5 pb-10">
        <div className="karta p-6">
          <p className="text-sm font-semibold text-pomocniczy">Numer zapytania {numer?.startsWith("PCM-DEMO") && <Demo />}</p>
          <p className="mt-1 font-naglowek text-3xl font-extrabold">{numer ?? "brak numeru"}</p>
          {sp.duplikat && <p className="mt-2 text-sm text-pomocniczy">Mamy już Twoje zapytanie z tym numerem telefonu. Nie wysyłamy go drugi raz, instalator skontaktuje się w sprawie powyższego numeru.</p>}
        </div>
        <section className="karta p-6">
          <h2 className="text-lg">Co dalej</h2>
          <ol className="mt-3 space-y-3 text-sm">
            <li className="flex gap-3"><Ikona nazwa="telefon" className="mt-0.5 h-5 w-5 shrink-0 text-granat" /><span>W godzinach pracy call center ({g.od}–{g.do}, {g.dni}) zadzwonimy możliwie od razu. Poza godzinami dostaniesz SMS, że oddzwonimy.</span></li>
            <li className="flex gap-3"><Ikona nazwa="narzedzia" className="mt-0.5 h-5 w-5 shrink-0 text-granat" /><span>Instalator z Twojego regionu sprawdzi konfigurację i przygotuje wiążącą ofertę. Nic nie jest sprzedawane bez tej weryfikacji.</span></li>
            <li className="flex gap-3"><Ikona nazwa="zdjecie" className="mt-0.5 h-5 w-5 shrink-0 text-granat" /><span>Zdjęcia kotłowni, komina i starego kotła przyspieszą weryfikację.</span></li>
          </ol>
          <div className="mt-5 flex flex-col gap-3 sm:flex-row">
            <Link href={t ? `/zdjecia?t=${t}` : `/zdjecia${numer ? `?numer=${numer}` : ""}`} className="przycisk">Dosyłam zdjęcia</Link>
            {strefa ? <Link href={strefa} className="przycisk-drugi">Twoja strefa klienta</Link>
              : trybDemo() ? <Link href="/strefa-klienta/demo" className="przycisk-drugi">Zobacz strefę klienta (demo)</Link> : null}
          </div>
        </section>
        {t && <p className="text-sm text-pomocniczy">Link do dosyłania zdjęć jest ważny 30 dni. Jeśli podałeś e-mail, wysłaliśmy go też w potwierdzeniu.</p>}
        {!demo && !sp.duplikat && <ZdarzenieAnalityki etap="ZAPYTANIE" />}
        {demo && <Uwaga>Wersja pokazowa: zapytanie nie zostało zapisane ani przekazane żadnemu instalatorowi.</Uwaga>}
      </Kontener>
    </>
  );
}
