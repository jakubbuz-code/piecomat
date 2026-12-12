"use client";

import { useEffect, useRef } from "react";
import { pierwszyDotyk, przebiegLejka, zdarzenie } from "@/lib/analityka/zdarzenia";

/**
 * Ukryte pola formularza zapytania: `przebieg` (identyfikator przebiegu lejka) i `atrybucja` (pierwszy dotyk, JSON).
 * Serwer waliduje je w atrybucjaZFormularza (src/lib/analityka/atrybucja.ts). Przy pierwszym wyświetleniu zgłasza
 * zdarzenie „zapytanie_start”. Wstaw w każdym formularzu, który wysyła akcję wyslijZapytanie.
 * Wartości ustawiane po stronie przeglądarki (bez JS pola zostają puste – zapytanie i tak przechodzi).
 */
export function PolaAtrybucji({ zgloszenieStartu = true }: { zgloszenieStartu?: boolean }) {
  const przebieg = useRef<HTMLInputElement>(null);
  const atrybucja = useRef<HTMLInputElement>(null);
  const zgloszono = useRef(false);
  useEffect(() => {
    const d = pierwszyDotyk();
    if (przebieg.current) przebieg.current.value = przebiegLejka() ?? "";
    if (atrybucja.current) atrybucja.current.value = d ? JSON.stringify(d) : "";
    if (zgloszenieStartu && !zgloszono.current) zdarzenie("zapytanie_start");
    zgloszono.current = true;
  }, [zgloszenieStartu]);
  return (
    <>
      <input ref={przebieg} type="hidden" name="przebieg" defaultValue="" />
      <input ref={atrybucja} type="hidden" name="atrybucja" defaultValue="" />
    </>
  );
}
