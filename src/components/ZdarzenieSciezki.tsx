"use client";

import { useEffect, useRef } from "react";
import { zglosZdarzenieAnalityki } from "@/lib/analityka/przegladarka";

/**
 * Zgłasza etap ścieżki (raport konwersji 15h) raz na wyświetlenie. Bez ciasteczek i identyfikatorów.
 * Ten sam etap trafia do analityki strony – ale tylko po zgodzie statystycznej (zglosZdarzenieAnalityki).
 */
export function ZdarzenieSciezki({ etap, kategoria, wojewodztwo }: { etap: "START_DOBORU" | "WYNIK"; kategoria?: string | null; wojewodztwo?: string | null }) {
  const wyslano = useRef(false);
  useEffect(() => {
    if (wyslano.current) return;
    wyslano.current = true;
    const dane = JSON.stringify({ etap, kategoria: kategoria ?? null, wojewodztwo: wojewodztwo ?? null });
    if (navigator.sendBeacon) navigator.sendBeacon("/api/sciezka", new Blob([dane], { type: "application/json" }));
    else fetch("/api/sciezka", { method: "POST", body: dane, keepalive: true }).catch(() => {});
    zglosZdarzenieAnalityki({ nazwa: etap, kategoria, wojewodztwo });
  }, [etap, kategoria, wojewodztwo]);
  return null;
}
