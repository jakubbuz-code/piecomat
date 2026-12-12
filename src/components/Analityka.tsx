"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { zglosZdarzenieAnalityki } from "@/lib/analityka/przegladarka";
import type { EtapAnalityki } from "@/lib/analityka/analityka";
import { ZDARZENIE_ZGOD } from "@/lib/zgodyCookies";
import { utrwalPoZgodzie, zapamietajPierwszyDotyk } from "@/lib/analityka/zdarzenia";

/**
 * Odsłony stron dla analityki – tylko po zgodzie statystycznej (sprawdza zglosZdarzenieAnalityki).
 * Po udzieleniu zgody w banerze zgłaszamy bieżącą odsłonę od razu, bez przeładowania.
 */
export function Analityka() {
  const sciezka = usePathname();
  useEffect(() => {
    zglosZdarzenieAnalityki({ nazwa: "odslona", sciezka });
  }, [sciezka]);
  useEffect(() => {
    // Pierwszy dotyk (atrybucja zapytania) – w pamięci karty, bez ciasteczek; patrz src/lib/analityka/zdarzenia.ts.
    zapamietajPierwszyDotyk();
    const poZgodzie = () => {
      utrwalPoZgodzie();
      zglosZdarzenieAnalityki({ nazwa: "odslona", sciezka: location.pathname });
    };
    window.addEventListener(ZDARZENIE_ZGOD, poZgodzie);
    return () => window.removeEventListener(ZDARZENIE_ZGOD, poZgodzie);
  }, []);
  return null;
}

/** Etap lejka (np. ZAPYTANIE na stronie podziękowania) – raz na wyświetlenie, tylko do analityki. */
export function ZdarzenieAnalityki({ etap, kategoria, wojewodztwo }: { etap: EtapAnalityki; kategoria?: string | null; wojewodztwo?: string | null }) {
  const wyslano = useRef(false);
  useEffect(() => {
    if (wyslano.current) return;
    wyslano.current = true;
    zglosZdarzenieAnalityki({ nazwa: etap, kategoria, wojewodztwo });
  }, [etap, kategoria, wojewodztwo]);
  return null;
}
