import type { Metadata } from "next";
import { Kontener, NaglowekStrony } from "@/components/ui/Sekcja";
import { PrzesylanieZdjec } from "./PrzesylanieZdjec";

export const metadata: Metadata = { title: "Prześlij zdjęcia do weryfikacji", robots: { index: false } };

export default async function Zdjecia({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const surowy = Array.isArray(sp.numer) ? sp.numer[0] : sp.numer;
  const numer = surowy && /^PCM-[A-Z0-9-]{3,24}$/.test(surowy) ? surowy : null;
  return (
    <>
      <NaglowekStrony nadtytul="Weryfikacja konfiguracji" tytul="Prześlij zdjęcia" opis="Zdjęcia pozwalają instalatorowi zatwierdzić zestaw bez oględzin albo zdecydować, że oględziny są potrzebne." />
      <Kontener className="pb-10"><PrzesylanieZdjec numer={numer} /></Kontener>
    </>
  );
}
