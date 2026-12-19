"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { Ikona } from "@/components/ui/Ikona";
import type { PozycjaMenu } from "@/components/Naglowek";

const aktywna = (sciezka: string, href: string) => (href === "/" ? sciezka === "/" : sciezka === href || sciezka.startsWith(`${href}/`));

/** Link menu z aria-current dla bieżącej strony. */
export function LinkMenu({ href, className, children, onClick }: { href: string; className?: string; children: React.ReactNode; onClick?: () => void }) {
  const sciezka = usePathname() ?? "";
  return (
    <Link href={href} className={className} aria-current={aktywna(sciezka, href) ? "page" : undefined} onClick={onClick}>
      {children}
    </Link>
  );
}

/** Menu na telefon i tablet: pełna szerokość pod nagłówkiem, grupy linków, CTA zapytania na dole. Zamyka się po przejściu i klawiszem Esc. */
export function MenuMobilne({ grupy, cta }: { grupy: { tytul: string; pozycje: PozycjaMenu[] }[]; cta: { href: string; etykieta: string } }) {
  const [otwarte, ustawOtwarte] = useState(false);
  const sciezka = usePathname();
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  const [poprzedniaSciezka, ustawPoprzednia] = useState(sciezka);
  if (sciezka !== poprzedniaSciezka) {
    // Zmiana strony zamyka menu (bez efektu – ustawienie stanu w trakcie renderu wg dokumentacji React).
    ustawPoprzednia(sciezka);
    ustawOtwarte(false);
  }

  useEffect(() => {
    if (!otwarte) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && ustawOtwarte(false);
    // Panel kończy się dokładnie na dole ekranu, niezależnie od paska „demo” nad nagłówkiem.
    const dopasuj = () => {
      const el = panel.current;
      if (el) el.style.height = `${window.innerHeight - el.getBoundingClientRect().top}px`;
    };
    dopasuj();
    window.addEventListener("resize", dopasuj);
    const poprzedni = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", esc);
    return () => {
      document.body.style.overflow = poprzedni;
      window.removeEventListener("keydown", esc);
      window.removeEventListener("resize", dopasuj);
    };
  }, [otwarte]);

  const zamknij = () => ustawOtwarte(false);

  return (
    <div className="lg:hidden">
      <button
        type="button"
        onClick={() => ustawOtwarte((o) => !o)}
        aria-expanded={otwarte}
        aria-label={otwarte ? "Zamknij menu" : "Otwórz menu"}
        aria-controls={id}
        className="flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-przycisk border-[1.5px] border-granat/80 bg-white px-2.5 text-sm font-semibold"
      >
        <Ikona nazwa={otwarte ? "zamknij" : "menu"} />
        <span className="hidden min-[400px]:inline">{otwarte ? "Zamknij" : "Menu"}</span>
      </button>
      <div
        id={id}
        ref={panel}
        hidden={!otwarte}
        className="absolute inset-x-0 top-full z-40 h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain border-t border-ramka bg-biel"
      >
        <nav aria-label="Menu mobilne" className="mx-auto max-w-6xl px-4 pt-4 pb-8">
          <div className="grid gap-6 sm:grid-cols-2">
            {grupy.map((g) => (
              <div key={g.tytul}>
                <p className="mb-1 text-xs font-semibold tracking-[0.12em] text-pomocniczy uppercase">{g.tytul}</p>
                <ul className="divide-y divide-ramka border-y border-ramka">
                  {g.pozycje.map((p) => (
                    <li key={p.href}>
                      <LinkMenu href={p.href} onClick={zamknij} className="flex min-h-13 items-center justify-between gap-3 py-2.5 text-lg font-medium aria-[current=page]:font-semibold">
                        <span>
                          {p.etykieta}
                          {p.opis && <span className="block text-sm font-normal text-pomocniczy">{p.opis}</span>}
                        </span>
                        <Ikona nazwa="strzalka" className="h-4 w-4 shrink-0 text-pomocniczy" />
                      </LinkMenu>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </nav>
        <div className="sticky bottom-0 border-t border-ramka bg-white p-3 shadow-[0_-8px_24px_rgb(20_26_38/0.08)]">
          <Link href={cta.href} onClick={zamknij} className="przycisk w-full">
            {cta.etykieta}
          </Link>
        </div>
      </div>
    </div>
  );
}
