import type { Metadata } from "next";
import { Kontener, NaglowekStrony } from "@/components/ui/Sekcja";
import { FormularzRejestracji } from "./Formularz";

export const metadata: Metadata = {
  alternates: { canonical: "/dla-instalatorow/rejestracja" },
  title: "Rejestracja instalatora",
  description: "Zarejestruj firmę instalatorską: podaj dane firmy, obszar działania, uprawnienia i ubezpieczenie. Konto aktywuje nadzór po weryfikacji.",
};

export default function Rejestracja() {
  return (
    <>
      <NaglowekStrony nadtytul="Dla instalatorów" tytul="Rejestracja firmy" opis="Podaj dane firmy, obszar działania, uprawnienia i ubezpieczenie. Konto aktywuje nadzór po weryfikacji." />
      <Kontener className="max-w-3xl pb-10"><FormularzRejestracji /></Kontener>
    </>
  );
}
