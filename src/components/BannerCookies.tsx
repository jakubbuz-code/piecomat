"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BRAK_ZGOD, NAZWA_CIASTKA_ZGOD, ZDARZENIE_ZGOD, ciasteczkoZNaglowka, odczytajZgody, zapiszZgody, type ZgodyCookies } from "@/lib/zgodyCookies";

export const ZDARZENIE_USTAWIEN = "pcm:ustawienia-cookies";
/** Ważność zapisu wyboru (pół roku) – po tym czasie baner pyta ponownie. */
const WAZNOSC_S = 182 * 24 * 3600;

/**
 * Baner cookies (sekcja 17): niezbędne zawsze, statystyczne i marketingowe domyślnie odrzucone.
 * Bez wyboru nic opcjonalnego nie działa (np. pomiar reklam).
 */
export function BannerCookies() {
  const [widoczny, ustawWidoczny] = useState(false);
  const [szczegoly, ustawSzczegoly] = useState(false);
  const [zgody, ustawZgody] = useState<ZgodyCookies>(BRAK_ZGOD);
  const pasek = useRef<HTMLDivElement>(null);

  // Baner nie może przykrywać treści (np. pierwszego pytania przewodnika na telefonie):
  // dopóki jest widoczny, strona dostaje dolny odstęp równy jego wysokości.
  useEffect(() => {
    const el = pasek.current;
    if (!widoczny || !el) return;
    const ustaw = () => { document.body.style.paddingBottom = `${el.offsetHeight}px`; };
    ustaw();
    const obs = new ResizeObserver(ustaw);
    obs.observe(el);
    return () => { obs.disconnect(); document.body.style.paddingBottom = ""; };
  }, [widoczny, szczegoly]);

  useEffect(() => {
    const z = odczytajZgody(ciasteczkoZNaglowka(document.cookie, NAZWA_CIASTKA_ZGOD));
    // Odczyt ciasteczka możliwy dopiero w przeglądarce – stan ustawiany po zamontowaniu.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!z) ustawWidoczny(true); else ustawZgody(z);
    const otworz = () => { ustawWidoczny(true); ustawSzczegoly(true); };
    window.addEventListener(ZDARZENIE_USTAWIEN, otworz);
    return () => window.removeEventListener(ZDARZENIE_USTAWIEN, otworz);
  }, []);

  const zapisz = (z: ZgodyCookies) => {
    const bezpieczne = location.protocol === "https:" ? "; secure" : "";
    document.cookie = `${NAZWA_CIASTKA_ZGOD}=${zapiszZgody(z)}; path=/; max-age=${WAZNOSC_S}; samesite=lax${bezpieczne}`;
    ustawZgody(z);
    ustawWidoczny(false);
    ustawSzczegoly(false);
    window.dispatchEvent(new Event(ZDARZENIE_ZGOD));
  };

  if (!widoczny) return null;
  return (
    <div ref={pasek} role="dialog" aria-modal="false" aria-labelledby="cookies-tytul" className="fixed inset-x-0 bottom-0 z-50 max-h-[60dvh] overflow-y-auto border-t border-ramka bg-white px-3 py-2 shadow-[0_-8px_24px_rgb(20_26_38/0.08)] md:max-h-[40dvh] md:px-4 md:py-3">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 md:flex-row md:items-center md:justify-between md:gap-6">
        <div className="min-w-0">
          <p className="text-xs text-pomocniczy md:text-sm"><span id="cookies-tytul" className="font-semibold text-granat">Pliki cookies. </span><span className="md:hidden">Niezbędne zawsze, statystyczne i marketingowe tylko za zgodą. </span><span className="hidden md:inline">Używamy plików niezbędnych do działania strony. Za Twoją zgodą także statystycznych (np. zbiorcze liczniki wyświetleń reklam partnerów, bez profilowania) i marketingowych. </span><Link className="link" href="/polityka-prywatnosci">Polityka prywatności</Link>.</p>
          {szczegoly && (
            <fieldset className="mt-3 space-y-2 text-sm">
              <legend className="sr-only">Rodzaje plików cookies</legend>
              <label className="flex items-start gap-3"><input type="checkbox" checked disabled className="mt-0.5 h-5 w-5" /><span><strong>Niezbędne</strong> – zawsze włączone (sesja, bezpieczeństwo, zapis tego wyboru).</span></label>
              <label className="flex items-start gap-3"><input type="checkbox" checked={zgody.statystyczne} onChange={(e) => ustawZgody({ ...zgody, statystyczne: e.target.checked })} className="mt-0.5 h-5 w-5 accent-granat" /><span><strong>Statystyczne</strong> – zbiorcze statystyki odwiedzin i ścieżki doboru oraz pomiar wyświetleń i kliknięć reklam, bez profilowania.</span></label>
              <label className="flex items-start gap-3"><input type="checkbox" checked={zgody.marketingowe} onChange={(e) => ustawZgody({ ...zgody, marketingowe: e.target.checked })} className="mt-0.5 h-5 w-5 accent-granat" /><span><strong>Marketingowe</strong> – obecnie nieużywane; zapytamy, zanim je włączymy.</span></label>
            </fieldset>
          )}
        </div>
        {/* Trzy przyciski o równej wadze (bez pomarańczu – ten jest zarezerwowany dla zapytania o montaż). */}
        <div className="grid shrink-0 grid-cols-3 gap-1.5 sm:flex sm:gap-2">
          <button type="button" className="przycisk-drugi min-h-10 px-2 text-xs sm:min-h-11 sm:px-4 sm:text-sm" onClick={() => zapisz(BRAK_ZGOD)}>Tylko niezbędne</button>
          {szczegoly
            ? <button type="button" className="przycisk-drugi min-h-10 px-2 text-xs sm:min-h-11 sm:px-4 sm:text-sm" onClick={() => zapisz(zgody)}>Zapisz wybór</button>
            : <button type="button" className="przycisk-drugi min-h-10 px-2 text-xs sm:min-h-11 sm:px-4 sm:text-sm" onClick={() => ustawSzczegoly(true)}>Ustawienia</button>}
          <button type="button" className="przycisk-drugi min-h-10 bg-granat px-2 text-xs text-white hover:bg-granat/90 sm:min-h-11 sm:px-4 sm:text-sm" onClick={() => zapisz({ statystyczne: true, marketingowe: true })}><span className="sm:hidden">Akceptuj</span><span className="hidden sm:inline">Akceptuj wszystkie</span></button>
        </div>
      </div>
    </div>
  );
}

/** Link w stopce: ponowne otwarcie ustawień cookies. */
export function UstawieniaCookies() {
  return <button type="button" className="inline-flex min-h-8 items-center hover:text-biel" onClick={() => window.dispatchEvent(new Event(ZDARZENIE_USTAWIEN))}>Ustawienia cookies</button>;
}
