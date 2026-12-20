import type { Metadata } from "next";
import { StronaPrawna } from "@/components/formularze/StronaPrawna";
import { marka } from "@/config/marka";
import { bazaDostepna, db } from "@/lib/db";
import { wczytajCentralke } from "@/lib/centralka/baza";
import { nagrywajPolaczenie } from "@/lib/centralka/ustawienia";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  alternates: { canonical: "/polityka-prywatnosci" },
  title: "Polityka prywatności",
  description: "Jak Piecomat przetwarza dane osobowe w doborze ogrzewania, zapytaniach o wycenę i formularzach. Zasady ochrony danych i prawa osób, których dane dotyczą.",
};

export default async function Polityka() {
  const centralka = bazaDostepna() ? await wczytajCentralke(db()) : null;
  const nagrywanie = centralka ? nagrywajPolaczenie(centralka) : false;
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
        { naglowek: "Pliki cookies", opis: "Domyślnie używamy wyłącznie plików niezbędnych. Zgody wybierasz w banerze (niezbędne, statystyczne, marketingowe); wszystkie opcjonalne są domyślnie wyłączone, a ustawienia zmienisz w każdej chwili linkiem „Ustawienia cookies” w stopce. Wyświetlenia i kliknięcia reklam partnerów liczymy wyłącznie zbiorczo (liczniki dzienne kampanii, bez identyfikatorów i bez profilowania) i tylko po zgodzie na cookies statystyczne." },
        { naglowek: "Reklamy i oferty partnerów", opis: "Reklamy są zawsze oznaczone „Reklama” lub „Partner” i dobierane wyłącznie do treści strony (kategoria, województwo, etap), nigdy na podstawie profilu użytkownika. Nie wpływają na dobór, ranking, ocenę urządzeń ani rekomendację instalatora. Dane do partnera oferty dodatkowej przekazujemy tylko po osobnej zgodzie w formularzu oferty." },
        { naglowek: "Centralka telefoniczna", opis: "Instalator może kontaktować się z klientem przez numer centralki Piecomatu. Przy zapytaniu zapisujemy dane o połączeniu: kto dzwonił, kiedy, czas trwania i czy połączenie zostało odebrane – w celu obsługi zapytania i rozliczeń jakości obsługi (czas reakcji)." },
        nagrywanie
          ? { naglowek: "Nagrywanie rozmów", opis: `Rozmowy prowadzone przez centralkę są nagrywane. Przed połączeniem obie strony słyszą komunikat: „${centralka!.komunikatNagrywania}”. Podstawa prawna, cel i okres przechowywania nagrań: do uzupełnienia przez administratora przed włączeniem nagrywania.` }
          : { naglowek: "Nagrywanie rozmów", opis: "Rozmowy przez centralkę nie są nagrywane. Jeżeli nagrywanie zostanie włączone, rozmówcy usłyszą komunikat przed połączeniem, a zasady nagrywania opiszemy w tym miejscu." },
        { naglowek: "Charakter serwisu", opis: marka.zastrzezenie },
      ]}
    />
  );
}
