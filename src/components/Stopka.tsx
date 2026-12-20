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

const klasaLinku = "inline-flex min-h-9 items-center text-biel/80 underline-offset-[3px] hover:text-biel hover:underline";

export function Stopka() {
  return (
    <footer className="mt-20 bg-granat text-biel/80">
      <div className="mx-auto grid max-w-6xl gap-x-8 gap-y-10 px-4 py-12 md:py-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,2.4fr)]">
        <div>
          <Logo wariant="ciemne" />
          <p className="mt-4 font-naglowek text-lg font-bold text-biel">{marka.haslo}</p>
          <p className="mt-3 max-w-sm text-sm">{marka.zastrzezenie}</p>
          <p className="mt-3 max-w-sm text-sm">
            Zarabiamy na linkach partnerskich do sklepów i na zapytaniach przekazywanych jednemu instalatorowi. Nie wpływa to na dobór ani kolejność.{" "}
            <Link href="/jak-zarabiamy" className="font-semibold text-biel underline underline-offset-[3px]">Jak zarabiamy</Link>
          </p>
        </div>
        <div className="grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-4 lg:grid-cols-4">
          {grupyMenu.map((g) => (
            <nav key={g.tytul} aria-label={g.tytul} className="text-[0.95rem]">
              <p className="mb-2 text-xs font-semibold tracking-[0.12em] text-biel/60 uppercase">{g.tytul}</p>
              <ul>
                {g.pozycje.map((p) => (
                  <li key={p.href}><Link href={p.href} className={klasaLinku}>{p.etykieta}</Link></li>
                ))}
              </ul>
            </nav>
          ))}
          <nav aria-label="Informacje prawne" className="text-[0.95rem]">
            <p className="mb-2 text-xs font-semibold tracking-[0.12em] text-biel/60 uppercase">Informacje</p>
            <ul>
              {prawne.map((p) => (
                <li key={p.href}><Link href={p.href} className={klasaLinku}>{p.etykieta}</Link></li>
              ))}
              <li className="[&_button]:min-h-9 [&_button]:text-biel/80 [&_button:hover]:text-biel"><UstawieniaCookies /></li>
            </ul>
          </nav>
        </div>
      </div>
      <div className="border-t border-white/10">
        <p className="mx-auto max-w-6xl px-4 py-4 text-xs text-biel/65">
          © {new Date().getFullYear()} {marka.domena} · Wszystkie kwoty są szacunkiem. Wiążąca cena po weryfikacji instalatora.
        </p>
      </div>
    </footer>
  );
}
