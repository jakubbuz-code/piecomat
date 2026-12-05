import Link from "next/link";
import { Logo } from "@/components/Logo";
import { Ikona } from "@/components/ui/Ikona";

export const menu = [
  { href: "/dobor", etykieta: "Dobór ogrzewania" },
  { href: "/porownaj", etykieta: "Porównaj" },
  { href: "/kalkulator", etykieta: "Koszt z montażem" },
  { href: "/dotacje", etykieta: "Dotacje" },
  { href: "/poradniki", etykieta: "Poradniki" },
  { href: "/dla-instalatorow", etykieta: "Dla instalatorów" },
];

export function PasekDemo() {
  return (
    <div className="bg-granat px-4 py-1.5 text-center text-xs text-biel/90">
      Wersja pokazowa. Wszystko oznaczone „demo” to dane fikcyjne do oceny wyglądu i działania.
    </div>
  );
}

export function Naglowek() {
  return (
    <header className="sticky top-0 z-40 border-b border-ramka bg-biel/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4">
        <Link href="/" aria-label="Piecomat – strona główna"><Logo /></Link>
        <nav className="hidden items-center gap-5 text-sm font-medium lg:flex" aria-label="Menu główne">
          {menu.map((m) => (
            <Link key={m.href} href={m.href} className="text-granat/80 hover:text-zar">{m.etykieta}</Link>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <Link href="/dobor" className="przycisk hidden min-h-10 px-4 text-sm sm:inline-flex">Dobierz ogrzewanie</Link>
          <details className="group relative lg:hidden">
            <summary className="flex h-11 w-11 cursor-pointer list-none items-center justify-center rounded-przycisk border border-ramka bg-white" aria-label="Otwórz menu">
              <Ikona nazwa="menu" />
            </summary>
            <nav className="karta absolute right-0 mt-2 flex w-64 flex-col p-2 shadow-lg" aria-label="Menu mobilne">
              {menu.map((m) => (
                <Link key={m.href} href={m.href} className="rounded-xl px-3 py-3 font-medium hover:bg-biel">{m.etykieta}</Link>
              ))}
              <Link href="/dobor" className="przycisk mt-2">Dobierz ogrzewanie</Link>
            </nav>
          </details>
        </div>
      </div>
    </header>
  );
}
