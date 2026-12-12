"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { FAQ, GRUPY_FAQ, blokiOdpowiedzi, tekstOdpowiedzi, type GrupaFaq } from "@/lib/tresci/faq";
import { normalizuj, rdzen, SLOWA_POMOCNICZE } from "@/lib/asystent/tekst";
import { TrescMdx } from "./TrescMdx";
import { Zrodla } from "./Zrodla";
import { Odznaka } from "@/components/ui/Odznaka";

const indeks = FAQ.map((p) => ({ p, tekst: normalizuj(`${p.pytanie} ${p.slowa?.join(" ") ?? ""} ${tekstOdpowiedzi(p)}`) }));

/** Dopasowanie: każde znaczące słowo zapytania (jego rdzeń) występuje w pytaniu, słowach kluczowych lub odpowiedzi. */
function pasuje(tekst: string, zapytanie: string): boolean {
  const slowa = normalizuj(zapytanie).split(/[^a-z0-9]+/).filter((w) => w.length >= 2 && !SLOWA_POMOCNICZE.has(w));
  return slowa.every((w) => tekst.includes(w.length > 4 ? rdzen(w) : w));
}

export function ListaFaq() {
  const [zapytanie, ustawZapytanie] = useState("");
  const [grupa, ustawGrupe] = useState<GrupaFaq | "wszystkie">("wszystkie");
  const [otwarte, ustawOtwarte] = useState<string | null>(null);

  // Wejście z linku /faq#kotwica (asystent, poradniki): otwórz i przewiń do pytania.
  useEffect(() => {
    const otworz = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      if (!id || !FAQ.some((p) => p.id === id)) return;
      ustawGrupe("wszystkie");
      ustawZapytanie("");
      ustawOtwarte(id);
      requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: "start" }));
    };
    otworz();
    window.addEventListener("hashchange", otworz);
    return () => window.removeEventListener("hashchange", otworz);
  }, []);

  const widoczne = useMemo(
    () => indeks.filter(({ p, tekst }) => (grupa === "wszystkie" || p.grupa === grupa) && (!zapytanie.trim() || pasuje(tekst, zapytanie))).map((x) => x.p),
    [zapytanie, grupa],
  );
  const liczby = useMemo(() => Object.fromEntries(GRUPY_FAQ.map((g) => [g.id, indeks.filter(({ p, tekst }) => p.grupa === g.id && (!zapytanie.trim() || pasuje(tekst, zapytanie))).length])), [zapytanie]);

  return (
    <div>
      <div className="sticky top-16 z-10 -mx-4 bg-biel/95 px-4 pt-2 pb-3 backdrop-blur">
        <label htmlFor="szukaj-faq" className="sr-only">Szukaj w pytaniach</label>
        <div className="relative">
          <span className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-pomocniczy" aria-hidden="true"><svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg></span>
          <input
            id="szukaj-faq"
            type="search"
            className="pole pl-12"
            placeholder="Szukaj, np. dotacja na pompę ciepła, lista ZUM, komin"
            value={zapytanie}
            onChange={(e) => ustawZapytanie(e.target.value)}
            autoComplete="off"
          />
        </div>
        <div className="mt-3 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]" role="group" aria-label="Filtruj według tematu">
          {[{ id: "wszystkie" as const, nazwa: "Wszystkie" }, ...GRUPY_FAQ].map((g) => {
            const ile = g.id === "wszystkie" ? Object.values(liczby).reduce((a, b) => a + b, 0) : liczby[g.id];
            const aktywna = grupa === g.id;
            return (
              <button
                key={g.id}
                type="button"
                aria-pressed={aktywna}
                onClick={() => ustawGrupe(g.id)}
                className={`min-h-10 shrink-0 rounded-full border px-4 text-sm font-semibold whitespace-nowrap transition-colors ${aktywna ? "border-granat bg-granat text-white" : "border-popiol bg-white text-granat hover:border-granat/40"}`}
              >
                {g.nazwa} <span className={aktywna ? "text-white/70" : "text-pomocniczy"}>{ile}</span>
              </button>
            );
          })}
        </div>
      </div>

      <p className="mt-2 text-sm text-pomocniczy" aria-live="polite">
        {zapytanie.trim() ? `Znaleziono ${widoczne.length} ${widoczne.length === 1 ? "pytanie" : widoczne.length % 10 >= 2 && widoczne.length % 10 <= 4 && (widoczne.length % 100 < 10 || widoczne.length % 100 >= 20) ? "pytania" : "pytań"}` : ""}
      </p>

      {widoczne.length === 0 ? (
        <div className="karta mt-4 p-6 text-center">
          <p className="font-semibold">Nie mamy jeszcze takiego pytania.</p>
          <p className="mt-1 text-sm text-pomocniczy">Zapytaj asystenta – odpowie tylko na podstawie zweryfikowanych danych albo powie wprost, że czegoś nie wie.</p>
          <Link href={`/asystent?q=${encodeURIComponent(zapytanie)}`} className="przycisk mt-4">Zapytaj asystenta</Link>
        </div>
      ) : (
        <div className="mt-2 space-y-8">
          {GRUPY_FAQ.filter((g) => widoczne.some((p) => p.grupa === g.id)).map((g) => (
            <section key={g.id} aria-labelledby={`grupa-${g.id}`}>
              <h2 id={`grupa-${g.id}`} className="text-xl md:text-2xl">{g.nazwa}</h2>
              <div className="mt-3 space-y-3">
                {widoczne.filter((p) => p.grupa === g.id).map((p) => (
                  <details
                    key={p.id}
                    id={p.id}
                    className="karta group scroll-mt-52 md:scroll-mt-48 open:border-plomien/40"
                    open={otwarte === p.id || undefined}
                    onToggle={(e) => { if ((e.currentTarget as HTMLDetailsElement).open) ustawOtwarte(p.id); }}
                  >
                    <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 font-semibold text-granat md:px-5 [&::-webkit-details-marker]:hidden">
                      <span>{p.pytanie}</span>
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-biel text-zar transition-transform group-open:rotate-180" aria-hidden="true">
                        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 9 6 6 6-6" /></svg>
                      </span>
                    </summary>
                    <div className="space-y-3 border-t border-ramka px-4 pt-3 pb-4 md:px-5">
                      {p.doWeryfikacji && <Odznaka rodzaj="weryfikacja">część odpowiedzi do weryfikacji</Odznaka>}
                      <TrescMdx bloki={blokiOdpowiedzi(p)} className="space-y-3 [&_p]:leading-relaxed" />
                      <Zrodla zrodla={p.zrodla} />
                      <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                        <Link href={`/asystent?q=${encodeURIComponent(p.pytanie)}`} className="link">Dopytaj asystenta</Link>
                        <a href={`#${p.id}`} className="text-pomocniczy underline-offset-4 hover:underline">Link do pytania</a>
                      </p>
                    </div>
                  </details>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
