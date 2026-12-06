"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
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
    <div role="dialog" aria-modal="false" aria-labelledby="cookies-tytul" className="fixed inset-x-0 bottom-0 z-50 border-t border-ramka bg-white p-4 shadow-[0_-12px_30px_-20px_rgba(23,32,51,0.5)]">
      <div className="mx-auto max-w-4xl">
        <p id="cookies-tytul" className="font-semibold">Pliki cookies</p>
        <p className="mt-1 text-sm text-pomocniczy">Używamy plików niezbędnych do działania strony. Za Twoją zgodą także statystycznych (np. zbiorcze liczniki wyświetleń reklam partnerów, bez profilowania) i marketingowych. Szczegóły w <Link className="link" href="/polityka-prywatnosci">polityce prywatności</Link>.</p>
        {szczegoly && (
          <fieldset className="mt-3 space-y-2 text-sm">
            <legend className="sr-only">Rodzaje plików cookies</legend>
            <label className="flex items-start gap-3"><input type="checkbox" checked disabled className="mt-0.5 h-5 w-5" /><span><strong>Niezbędne</strong> – zawsze włączone (sesja, bezpieczeństwo, zapis tego wyboru).</span></label>
            <label className="flex items-start gap-3"><input type="checkbox" checked={zgody.statystyczne} onChange={(e) => ustawZgody({ ...zgody, statystyczne: e.target.checked })} className="mt-0.5 h-5 w-5" /><span><strong>Statystyczne</strong> – zbiorcze statystyki odwiedzin i ścieżki doboru oraz pomiar wyświetleń i kliknięć reklam, bez profilowania.</span></label>
            <label className="flex items-start gap-3"><input type="checkbox" checked={zgody.marketingowe} onChange={(e) => ustawZgody({ ...zgody, marketingowe: e.target.checked })} className="mt-0.5 h-5 w-5" /><span><strong>Marketingowe</strong> – obecnie nieużywane; zapytamy, zanim je włączymy.</span></label>
          </fieldset>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className="przycisk-drugi" onClick={() => zapisz(BRAK_ZGOD)}>Tylko niezbędne</button>
          {szczegoly
            ? <button type="button" className="przycisk-drugi" onClick={() => zapisz(zgody)}>Zapisz wybór</button>
            : <button type="button" className="przycisk-drugi" onClick={() => ustawSzczegoly(true)}>Ustawienia</button>}
          <button type="button" className="przycisk" onClick={() => zapisz({ statystyczne: true, marketingowe: true })}>Akceptuj wszystkie</button>
        </div>
      </div>
    </div>
  );
}

/** Link w stopce: ponowne otwarcie ustawień cookies. */
export function UstawieniaCookies() {
  return <button type="button" className="inline-flex min-h-8 items-center hover:text-biel" onClick={() => window.dispatchEvent(new Event(ZDARZENIE_USTAWIEN))}>Ustawienia cookies</button>;
}
