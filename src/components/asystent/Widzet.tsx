"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Ikona } from "@/components/ui/Ikona";

/** Ścieżki, na których przycisk nie jest potrzebny albo przeszkadza (sam asystent, formularze, panele). */
const BEZ_WIDZETU = ["/asystent", "/zapytanie", "/panel", "/instalator", "/logowanie", "/konto", "/strefa-klienta"];

/**
 * Pływający przycisk „Zapytaj asystenta” – do wpięcia w układ strony publicznej:
 * src/app/(strona)/layout.tsx, po <Stopka />: `<Widzet />`.
 * Na stronach z przyklejonym paskiem (data-przyklejony) przycisk podnosi się nad pasek.
 */
export function Widzet() {
  const sciezka = usePathname() ?? "";
  if (BEZ_WIDZETU.some((s) => sciezka === s || sciezka.startsWith(`${s}/`))) return null;
  // Porównywarka i karta modelu mają własne przyklejone paski na dole – na telefonie przycisk by je zasłaniał.
  const zPaskiem = sciezka.startsWith("/porownaj") || sciezka.startsWith("/produkty/");
  return (
    <Link
      href="/asystent"
      className={`fixed right-4 bottom-4 z-30 ${zPaskiem ? "hidden md:inline-flex" : "inline-flex"} min-h-12 items-center gap-2 rounded-full bg-granat px-4 font-semibold text-white shadow-lg shadow-granat/25 transition hover:bg-granat/90 focus-visible:outline-offset-4 md:right-6 md:bottom-6 [body:has([data-przyklejony])_&]:bottom-24 lg:[body:has([data-przyklejony])_&]:bottom-6`}
    >
      <span className="grid h-7 w-7 place-items-center rounded-full bg-white/15" aria-hidden="true"><Ikona nazwa="pytanie" className="h-4 w-4" /></span>
      <span>Zapytaj asystenta</span>
    </Link>
  );
}
