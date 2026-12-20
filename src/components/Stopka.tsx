import Link from "next/link";
import { Logo } from "@/components/Logo";
import { marka } from "@/config/marka";
import { UstawieniaCookies } from "@/components/BannerCookies";
import { grupyMenu } from "@/components/Naglowek";

const prawne = [
  { href: "/numer", etykieta: "Numer Piecomatu – kto dzwoni?" },
  { href: "/redakcja", etykieta: "Redakcja i metodologia" },
  { href: "/polityka-prywatnosci", etykieta: "Polityka prywatności" },
  { href: "/regulamin", etykieta: "Regulamin" },
  { href: "/regulamin-sprzedazy", etykieta: "Regulamin sprzedaży" },
  { href: "/logowanie", etykieta: "Logowanie do panelu" },
];

const klasaLinku = "inline-flex min-h-9 items-center text-granat underline-offset-[3px] hover:underline";
const klasaGlowki = "mb-2 font-mono text-xs font-medium tracking-[0.1em] text-pomocniczy uppercase";

/** Stopka w stylu „Magazyn ekspertów”: papier, gruba linia, hasło w kroju szeryfowym, kolumny z główkami mono. */
export function Stopka() {
  return (
    <footer className="mt-20 border-t-[3px] border-double border-granat bg-biel text-granat">
      <div className="mx-auto grid max-w-[1240px] gap-x-10 gap-y-10 px-5 py-12 md:px-10 md:py-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,2.2fr)]">
        <div>
          <Logo />
          <p className="mt-5 font-naglowek text-[1.6rem] leading-tight tracking-[-0.02em] italic">{marka.haslo}</p>
          <p className="mt-4 max-w-sm text-sm text-pomocniczy">{marka.zastrzezenie}</p>
          <p className="mt-3 max-w-sm text-sm text-pomocniczy">
            Zarabiamy na linkach partnerskich do sklepów i na zapytaniach przekazywanych jednemu instalatorowi. Nie wpływa to na dobór ani kolejność.{" "}
            <Link href="/jak-zarabiamy" className="link">Jak zarabiamy</Link>
          </p>
        </div>
        <div className="grid grid-cols-2 gap-x-6 gap-y-8 border-t border-ramka pt-8 sm:grid-cols-4 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-10">
          {grupyMenu.map((g) => (
            <nav key={g.tytul} aria-label={g.tytul} className="text-[0.95rem]">
              <p className={klasaGlowki}>{g.tytul}</p>
              <ul>
                {g.pozycje.map((p) => (
                  <li key={p.href}><Link href={p.href} className={klasaLinku}>{p.etykieta}</Link></li>
                ))}
              </ul>
            </nav>
          ))}
          <nav aria-label="Informacje prawne" className="text-[0.95rem]">
            <p className={klasaGlowki}>Informacje</p>
            <ul>
              {prawne.map((p) => (
                <li key={p.href}><Link href={p.href} className={klasaLinku}>{p.etykieta}</Link></li>
              ))}
              <li className="[&_button]:min-h-9 [&_button]:text-granat [&_button:hover]:underline"><UstawieniaCookies /></li>
            </ul>
          </nav>
        </div>
      </div>
      <div className="border-t border-granat">
        <p className="mx-auto flex max-w-[1240px] flex-wrap justify-between gap-2 px-5 py-4 font-mono text-xs text-pomocniczy md:px-10">
          <span>© {new Date().getFullYear()} {marka.domena}</span>
          <span>Wszystkie kwoty są szacunkiem. Wiążąca cena po weryfikacji instalatora.</span>
        </p>
      </div>
    </footer>
  );
}
