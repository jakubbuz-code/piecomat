"use client";

import Link from "next/link";
import { Fragment, useEffect, useRef, useState } from "react";
import type { OdpowiedzAsystenta } from "@/lib/asystent/odpowiedz";
import { dataPolska } from "@/lib/tresci/zrodla";
import { Odznaka } from "@/components/ui/Odznaka";
import { Ikona } from "@/components/ui/Ikona";

type Wiadomosc = { id: number; autor: "ty"; tekst: string } | { id: number; autor: "asystent"; odp: OdpowiedzAsystenta } | { id: number; autor: "blad"; tekst: string };

export const PRZYKLADOWE_PYTANIA = [
  "Ile dotacji dostanę na pompę ciepła?",
  "Jakie są progi dochodowe w Czystym Powietrzu?",
  "Co to jest lista ZUM?",
  "Czy kocioł gazowy ma dofinansowanie?",
  "Gdzie złożyć wniosek?",
  "Co powinno być w ofercie instalatora?",
];

/** Tekst odpowiedzi modelu: odnośniki [1] zamieniamy na linki do listy źródeł pod odpowiedzią. */
function TekstZCytatami({ tekst, idWiadomosci }: { tekst: string; idWiadomosci: number }) {
  const czesci = tekst.split(/(\[\d{1,2}\])/g);
  return (
    <>
      {czesci.map((c, i) => {
        const m = /^\[(\d{1,2})\]$/.exec(c);
        return m ? (
          <a key={i} href={`#zr-${idWiadomosci}-${m[1]}`} className="ml-0.5 align-super text-[0.7em] font-bold text-zar no-underline">[{m[1]}]</a>
        ) : (
          <Fragment key={i}>{c}</Fragment>
        );
      })}
    </>
  );
}

function OdpowiedzWidok({ odp, id }: { odp: OdpowiedzAsystenta; id: number }) {
  return (
    <div className="space-y-3">
      {!odp.znaleziono && <Odznaka rodzaj="weryfikacja">do weryfikacji</Odznaka>}
      <p className="whitespace-pre-line leading-relaxed">{odp.tryb === "model" ? <TekstZCytatami tekst={odp.tekst} idWiadomosci={id} /> : odp.tekst}</p>
      {odp.uwaga && <p className="text-xs text-amber-800">{odp.uwaga}</p>}
      {odp.zrodla.length > 0 && (
        <ol className="space-y-2">
          {odp.zrodla.map((z) => (
            <li key={z.nr} id={`zr-${id}-${z.nr}`} className="rounded-xl border border-ramka bg-white p-3 text-sm">
              <div className="flex items-start gap-2">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-biel text-xs font-bold text-zar">{z.nr}</span>
                <div className="min-w-0 flex-1">
                  <Link href={z.url} className="link">{z.tytul}</Link>
                  {z.demo && <span className="ml-2"><Odznaka rodzaj="demo">demo</Odznaka></span>}
                  {z.wycinek && <p className="mt-1 whitespace-pre-line text-pomocniczy">{z.wycinek}</p>}
                  {z.zewnetrzne.length > 0 && (
                    <p className="mt-1 text-xs text-pomocniczy">
                      Źródło:{" "}
                      {z.zewnetrzne.map((e, i) => (
                        <Fragment key={e.url}>
                          {i > 0 && "; "}
                          <a href={e.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">{e.nazwa}</a>
                          {/^\d{4}-/.test(e.sprawdzono) && ` (sprawdzono ${dataPolska(e.sprawdzono)})`}
                        </Fragment>
                      ))}
                    </p>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}
      {!odp.znaleziono && (
        <div className="flex flex-wrap gap-2">
          <a href="https://czystepowietrze.gov.pl" target="_blank" rel="noopener noreferrer" className="przycisk-drugi min-h-10 text-sm">Strona programu</a>
          <Link href="/faq" className="przycisk-drugi min-h-10 text-sm">Przeglądaj FAQ</Link>
          <Link href="/sprawdz-oferte" className="przycisk-drugi min-h-10 text-sm">Poproś o sprawdzenie oferty</Link>
          <Link href="/zapytanie" className="przycisk-drugi min-h-10 text-sm">Zapytanie o montaż</Link>
        </div>
      )}
    </div>
  );
}

export function Czat({ poczatkowe = "", trybModelu = false }: { poczatkowe?: string; trybModelu?: boolean }) {
  const [wiadomosci, ustawWiadomosci] = useState<Wiadomosc[]>([]);
  const [pytanie, ustawPytanie] = useState(poczatkowe);
  const [czeka, ustawCzeka] = useState(false);
  const licznik = useRef(0);
  const koniec = useRef<HTMLDivElement>(null);
  const pole = useRef<HTMLTextAreaElement>(null);

  // Pytanie z linku (/asystent?q=…, np. „Dopytaj asystenta” w FAQ) wysyłamy od razu, raz.
  const wyslanoPoczatkowe = useRef(false);
  useEffect(() => {
    if (wyslanoPoczatkowe.current || poczatkowe.trim().length < 3) return;
    wyslanoPoczatkowe.current = true;
    void wyslij(poczatkowe);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Po nowej wiadomości pokazujemy jej początek (odpowiedź czyta się od góry), a nie koniec strony.
  useEffect(() => {
    if (wiadomosci.length) koniec.current?.previousElementSibling?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [wiadomosci]);

  async function wyslij(tekst: string) {
    const q = tekst.trim();
    if (q.length < 3 || czeka) return;
    ustawWiadomosci((w) => [...w, { id: ++licznik.current, autor: "ty", tekst: q }]);
    ustawPytanie("");
    ustawCzeka(true);
    try {
      const r = await fetch("/api/asystent", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ pytanie: q }) });
      const dane = await r.json().catch(() => null);
      if (!r.ok || !dane) ustawWiadomosci((w) => [...w, { id: ++licznik.current, autor: "blad", tekst: dane?.blad ?? "Asystent jest chwilowo niedostępny. Spróbuj za chwilę." }]);
      else ustawWiadomosci((w) => [...w, { id: ++licznik.current, autor: "asystent", odp: dane as OdpowiedzAsystenta }]);
    } catch {
      ustawWiadomosci((w) => [...w, { id: ++licznik.current, autor: "blad", tekst: "Brak połączenia. Sprawdź internet i spróbuj ponownie." }]);
    } finally {
      ustawCzeka(false);
      pole.current?.focus();
    }
  }

  return (
    <div className="flex min-h-[calc(100dvh-4rem)] flex-col">
      <div className="flex-1 space-y-4 pb-4" aria-live="polite" aria-busy={czeka}>
        {wiadomosci.length === 0 && (
          <div className="karta p-5">
            <p className="font-semibold">Zadaj pytanie o ogrzewanie domu albo program Czyste Powietrze.</p>
            <p className="mt-1 text-sm text-pomocniczy">
              Odpowiadam {trybModelu ? "na podstawie" : "fragmentami"} zweryfikowanej bazy Piecomatu – FAQ, poradników i danych o dotacjach – zawsze z linkiem do źródła. Czego nie ma w bazie, nie zgaduję.
            </p>
            <p className="mt-4 text-xs font-semibold tracking-wide text-pomocniczy uppercase">Na przykład</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {PRZYKLADOWE_PYTANIA.map((p) => (
                <button key={p} type="button" onClick={() => wyslij(p)} className="min-h-10 rounded-full border border-popiol bg-white px-4 py-2 text-left text-sm font-medium text-granat hover:border-zar">
                  {p}
                </button>
              ))}
            </div>
          </div>
        )}
        {wiadomosci.map((w) =>
          w.autor === "ty" ? (
            <div key={w.id} className="flex scroll-mt-20 justify-end">
              <p className="max-w-[85%] rounded-2xl rounded-br-md bg-granat px-4 py-3 text-white">{w.tekst}</p>
            </div>
          ) : w.autor === "blad" ? (
            <p key={w.id} role="alert" className="scroll-mt-20 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{w.tekst}</p>
          ) : (
            <div key={w.id} className="flex scroll-mt-20 gap-3">
              <span className="mt-1 hidden h-8 w-8 sm:grid shrink-0 place-items-center rounded-full bg-zar text-white" aria-hidden="true"><Ikona nazwa="plomien" className="h-4 w-4" /></span>
              <div className="karta min-w-0 flex-1 rounded-tl-md p-3 sm:p-4">
                <p className="sr-only">Asystent:</p>
                <OdpowiedzWidok odp={w.odp} id={w.id} />
              </div>
            </div>
          ),
        )}
        {czeka && (
          <div className="flex items-center gap-3 text-sm text-pomocniczy">
            <span className="grid h-8 w-8 place-items-center rounded-full bg-zar/80 text-white" aria-hidden="true"><Ikona nazwa="plomien" className="h-4 w-4 animate-pulse" /></span>
            Szukam w zweryfikowanych danych…
          </div>
        )}
        <div ref={koniec} />
      </div>

      <form
        className="sticky bottom-0 -mx-4 border-t border-ramka bg-biel/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur"
        onSubmit={(e) => { e.preventDefault(); void wyslij(pytanie); }}
      >
        <label htmlFor="pytanie-asystent" className="sr-only">Twoje pytanie</label>
        <div className="flex items-end gap-2">
          <textarea
            id="pytanie-asystent"
            ref={pole}
            rows={1}
            maxLength={500}
            value={pytanie}
            onChange={(e) => ustawPytanie(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void wyslij(pytanie); } }}
            placeholder="Np. ile dotacji na kocioł na pellet?"
            className="pole max-h-40 min-h-12 resize-none py-3"
          />
          <button type="submit" className="przycisk shrink-0 px-4" disabled={czeka || pytanie.trim().length < 3} aria-label="Wyślij pytanie">
            <Ikona nazwa="strzalka" />
            <span className="hidden sm:inline">Wyślij</span>
          </button>
        </div>
        <p className="mt-2 text-[11px] leading-snug text-pomocniczy">
          Asystent może się mylić, decyzję o dotacji podejmuje fundusz. Nie zapisujemy treści pytań – nie wpisuj danych osobowych.
        </p>
      </form>
    </div>
  );
}
