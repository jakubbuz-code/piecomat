"use client";

import { useEffect } from "react";
import { moznaMierzyc, NAZWA_CIASTKA_ZGOD, ciasteczkoZNaglowka } from "@/lib/zgodyCookies";

/** Zlicza wyświetlenie reklamy raz na załadowanie strony – tylko po zgodzie na cookies statystyczne. */
export function PomiarWyswietlenia({ kampaniaId }: { kampaniaId: string }) {
  useEffect(() => {
    if (!moznaMierzyc(ciasteczkoZNaglowka(document.cookie, NAZWA_CIASTKA_ZGOD))) return;
    const body = JSON.stringify({ kampaniaId });
    if (navigator.sendBeacon) navigator.sendBeacon("/api/reklamy/wyswietlenie", new Blob([body], { type: "application/json" }));
    else void fetch("/api/reklamy/wyswietlenie", { method: "POST", body, headers: { "content-type": "application/json" }, keepalive: true });
  }, [kampaniaId]);
  return null;
}
