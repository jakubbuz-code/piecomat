import Link from "next/link";
import { Logo } from "@/components/Logo";
import { MenuMobilne, LinkMenu } from "@/components/MenuMobilne";

export type PozycjaMenu = { href: string; etykieta: string; opis?: string };

/** Górne menu (komputer) – narzędzia decyzji. Reszta w menu mobilnym i stopce. */
export const menu: PozycjaMenu[] = [
  { href: "/porownaj", etykieta: "Porównaj modele" },
  { href: "/kalkulator", etykieta: "Kalkulator mocy" },
  { href: "/dotacje", etykieta: "Dotacje" },
  { href: "/poradniki", etykieta: "Poradniki" },
  { href: "/sprawdz-oferte", etykieta: "Sprawdź ofertę" },
];

/** Grupy menu mobilnego i stopki – jedno źródło prawdy dla linków. */
export const grupyMenu: { tytul: string; pozycje: PozycjaMenu[] }[] = [
  {
    tytul: "Wybór i koszty",
    pozycje: [
      { href: "/", etykieta: "Dobór ogrzewania", opis: "kilka pytań o dom" },
      { href: "/porownaj", etykieta: "Porównaj modele" },
      { href: "/kalkulator", etykieta: "Kalkulator mocy" },
      { href: "/dotacje", etykieta: "Dotacje" },
      { href: "/sprawdz-oferte", etykieta: "Sprawdź ofertę", opis: "masz wycenę od firmy?" },
    ],
  },
  {
    tytul: "Wiedza i pomoc",
    pozycje: [
      { href: "/poradniki", etykieta: "Poradniki" },
      { href: "/faq", etykieta: "Częste pytania (FAQ)" },
      { href: "/asystent", etykieta: "Asystent" },
      { href: "/poradnik", etykieta: "Poradnik PDF o dotacjach" },
    ],
  },
  {
    tytul: "Piecomat",
    pozycje: [
      { href: "/o-nas", etykieta: "O nas" },
      { href: "/jak-zarabiamy", etykieta: "Jak zarabiamy" },
      { href: "/dla-instalatorow", etykieta: "Dla instalatorów" },
      { href: "/dla-gmin", etykieta: "Dla gmin" },
    ],
  },
];

export const CTA_ZAPYTANIA = { href: "/zapytanie", etykieta: "Zapytaj o montaż" };

export function PasekDemo() {
  return (
    <div className="demo-kreskowanie border-b border-ramka bg-biel px-4 py-1.5 text-center text-xs text-pomocniczy">
      <span className="mr-1.5 rounded-[4px] border border-dashed border-ramka-pola bg-white px-1 font-medium">demo</span>
      Wersja pokazowa – wszystko oznaczone „demo” to dane fikcyjne do oceny wyglądu i działania.
    </div>
  );
}

export function Naglowek() {
  return (
    <header className="sticky top-0 z-40 border-b border-ramka bg-biel/95 backdrop-blur supports-[backdrop-filter]:bg-biel/85">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 lg:h-[4.5rem]">
        <Link href="/" aria-label="Piecomat – strona główna" className="-ml-1 shrink-0 rounded-md p-1">
          <Logo />
        </Link>
        <nav className="hidden items-center gap-1 lg:flex" aria-label="Menu główne">
          {menu.map((m) => (
            <LinkMenu key={m.href} href={m.href} className="rounded-md px-3 py-2 text-[0.95rem] font-medium text-granat/85 hover:bg-white hover:text-granat aria-[current=page]:text-granat aria-[current=page]:underline aria-[current=page]:decoration-2 aria-[current=page]:underline-offset-[6px]">
              {m.etykieta}
            </LinkMenu>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <Link href={CTA_ZAPYTANIA.href} className="przycisk hidden min-h-11 px-4 text-[0.95rem] sm:inline-flex">
            {CTA_ZAPYTANIA.etykieta}
          </Link>
          <MenuMobilne grupy={grupyMenu} cta={CTA_ZAPYTANIA} />
        </div>
      </div>
    </header>
  );
}
