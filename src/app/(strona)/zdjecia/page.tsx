import type { Metadata } from "next";
import { Kontener, NaglowekStrony, Uwaga } from "@/components/ui/Sekcja";
import { bazaDostepna, db } from "@/lib/db";
import { zapytanieZTokenu } from "@/lib/pliki/token";
import { ETYKIETY_STATUSU_PLIKU } from "@/lib/pliki/dostep";
import { PrzesylanieZdjec } from "./PrzesylanieZdjec";

export const metadata: Metadata = { title: "Prześlij zdjęcia do weryfikacji", robots: { index: false }, referrer: "no-referrer" };

export default async function Zdjecia({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const surowy = Array.isArray(sp.numer) ? sp.numer[0] : sp.numer;
  const t = Array.isArray(sp.t) ? sp.t[0] : sp.t;
  const naglowek = <NaglowekStrony nadtytul="Weryfikacja konfiguracji" tytul="Prześlij zdjęcia" opis="Zdjęcia pozwalają instalatorowi zatwierdzić zestaw bez oględzin albo zdecydować, że oględziny są potrzebne." />;

  if (bazaDostepna()) {
    const id = await zapytanieZTokenu(t);
    const z = id ? await db().zapytanie.findUnique({ where: { id }, select: { numer: true, zanonimizowano: true, pliki: { where: { usunieto: null, rodzaj: "zdjecie" }, orderBy: { utworzono: "asc" }, select: { nazwa: true, status: true } } } }) : null;
    if (!z || z.zanonimizowano) {
      return (
        <>
          {naglowek}
          <Kontener className="max-w-3xl pb-10">
            <Uwaga rodzaj="ostrzezenie">Ten link jest nieważny lub wygasł. Link do przesyłania zdjęć znajdziesz w e-mailu z potwierdzeniem zapytania albo na stronie po wysłaniu zapytania. Jeśli go nie masz, zadzwonimy i pomożemy.</Uwaga>
          </Kontener>
        </>
      );
    }
    return (
      <>
        {naglowek}
        <Kontener className="pb-10"><PrzesylanieZdjec numer={z.numer} token={t!} przeslane={z.pliki.map((p) => ({ nazwa: p.nazwa, status: ETYKIETY_STATUSU_PLIKU[p.status] }))} /></Kontener>
      </>
    );
  }
  const numer = surowy && /^PCM-[A-Z0-9-]{3,24}$/.test(surowy) ? surowy : null;
  return (
    <>
      {naglowek}
      <Kontener className="pb-10"><PrzesylanieZdjec numer={numer} token={null} /></Kontener>
    </>
  );
}
