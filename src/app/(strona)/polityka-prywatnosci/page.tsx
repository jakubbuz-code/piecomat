import type { Metadata } from "next";
import { StronaPrawna } from "@/components/formularze/StronaPrawna";
import { marka } from "@/config/marka";

export const metadata: Metadata = {
  title: "Polityka prywatności",
  description: "Jak Piecomat przetwarza dane osobowe w doborze ogrzewania, zapytaniach o wycenę i formularzach. Zasady ochrony danych i prawa osób, których dane dotyczą.",
};

export default function Polityka() {
  return (
    <StronaPrawna
      tytul="Polityka prywatności"
      sekcje={[
        { naglowek: "Administrator danych", opis: `Administratorem danych osobowych jest ${marka.nazwa} (dane rejestrowe firmy do uzupełnienia). Kontakt w sprawach danych: do uzupełnienia.` },
        { naglowek: "Jakie dane zbieramy i po co", opis: "Dane z formularza zapytania, dane domu potrzebne do doboru, zdjęcia przesłane do weryfikacji, dane rejestracyjne instalatorów, dane techniczne i UTM." },
        { naglowek: "Podstawy prawne i zgody", opis: "Zgody są zbierane osobno i domyślnie niezaznaczone: kontakt telefoniczny, przekazanie zapytania instalatorom z regionu, marketing e-mail, przypomnienia o przeglądach. Zapisujemy wersję treści, datę, godzinę, adres IP i formularz." },
        { naglowek: "Odbiorcy danych", opis: "Instalatorzy zarejestrowani na platformie z regionu klienta (po zgodzie), dostawcy usług IT, SMS i e-mail, partnerzy ofert dodatkowych i finansowania wyłącznie po osobnej zgodzie." },
        { naglowek: "Okres przechowywania", opis: "Okresy przechowywania są konfigurowalne, po ich upływie dane są usuwane lub anonimizowane." },
        { naglowek: "Prawa osoby, której dane dotyczą", opis: "Dostęp, sprawdzenie, eksport i usunięcie danych, wycofanie zgody, wyłączenie przypomnień. Część z nich jest dostępna w strefie klienta." },
        { naglowek: "Pliki cookies", opis: "Domyślnie używamy wyłącznie plików niezbędnych. Cookies analityczne i marketingowe, w tym pomiar reklam partnerów, włączamy tylko po zgodzie z banera." },
        { naglowek: "Nagrywanie rozmów", opis: "Jeżeli nagrywanie rozmów zostanie włączone w centralce, rozmówcy zostaną o tym poinformowani, a zasady zapiszemy w tym dokumencie." },
        { naglowek: "Charakter serwisu", opis: marka.zastrzezenie },
      ]}
    />
  );
}
