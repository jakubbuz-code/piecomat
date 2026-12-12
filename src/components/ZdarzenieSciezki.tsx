"use client";

import { useEffect, useRef } from "react";
import { zglosZdarzenieAnalityki } from "@/lib/analityka/przegladarka";
import { zdarzenie } from "@/lib/analityka/zdarzenia";

/**
 * Zgłasza etap ścieżki (raport konwersji 15h, lejek strony) raz na wyświetlenie – przez wspólną funkcję `zdarzenie`
 * (bez ciasteczek). Ten sam etap trafia do analityki strony – ale tylko po zgodzie statystycznej (zglosZdarzenieAnalityki).
 */
export function ZdarzenieSciezki({ etap, kategoria, wojewodztwo }: { etap: "START_DOBORU" | "WYNIK"; kategoria?: string | null; wojewodztwo?: string | null }) {
  const wyslano = useRef(false);
  useEffect(() => {
    if (wyslano.current) return;
    wyslano.current = true;
    zdarzenie(etap === "START_DOBORU" ? "dobor_start" : "dobor_wynik", { kategoria, wojewodztwo });
    zglosZdarzenieAnalityki({ nazwa: etap, kategoria, wojewodztwo });
  }, [etap, kategoria, wojewodztwo]);
  return null;
}
