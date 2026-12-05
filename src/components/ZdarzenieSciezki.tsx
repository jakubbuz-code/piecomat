"use client";

import { useEffect, useRef } from "react";

/** Zgłasza etap ścieżki (raport konwersji 15h) raz na wyświetlenie. Bez ciasteczek i identyfikatorów. */
export function ZdarzenieSciezki({ etap, kategoria, wojewodztwo }: { etap: "START_DOBORU" | "WYNIK"; kategoria?: string | null; wojewodztwo?: string | null }) {
  const wyslano = useRef(false);
  useEffect(() => {
    if (wyslano.current) return;
    wyslano.current = true;
    const dane = JSON.stringify({ etap, kategoria: kategoria ?? null, wojewodztwo: wojewodztwo ?? null });
    if (navigator.sendBeacon) navigator.sendBeacon("/api/sciezka", new Blob([dane], { type: "application/json" }));
    else fetch("/api/sciezka", { method: "POST", body: dane, keepalive: true }).catch(() => {});
  }, [etap, kategoria, wojewodztwo]);
  return null;
}
