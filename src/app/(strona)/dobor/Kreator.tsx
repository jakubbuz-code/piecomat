"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { przedzialyRokuBudowy } from "@/lib/konfiguracja";
import { Ikona } from "@/components/ui/Ikona";

type Dane = Record<string, string>;
const KLUCZ = "pcm_dobor_v1";

interface Krok { pole: string; pytanie: string; podpowiedz?: string; opcje?: { w: string; e: string; o?: string }[]; typ?: "kod" | "liczba" | "zuzycie" }

const kroki: Krok[] = [
  { pole: "kod", pytanie: "Jaki jest kod pocztowy domu?", podpowiedz: "Na jego podstawie ustalimy województwo, powiat i gminę: cenniki, przepisy antysmogowe i instalatora.", typ: "kod" },
  { pole: "metraz", pytanie: "Ile metrów kwadratowych ogrzewasz?", podpowiedz: "Powierzchnia ogrzewana, bez garażu i nieogrzewanego strychu.", typ: "liczba" },
  { pole: "rok", pytanie: "Kiedy dom został zbudowany?", opcje: [...przedzialyRokuBudowy.map((p) => ({ w: p.klucz, e: p.etykieta })), { w: "nie_wiem", e: "Nie wiem" }] },
  { pole: "ocieplenie", pytanie: "Jak dom jest ocieplony?", opcje: [
    { w: "brak", e: "Brak ocieplenia", o: "ściany bez styropianu / wełny, stare okna" },
    { w: "czesciowe", e: "Częściowo", o: "np. tylko ściany albo tylko nowe okna" },
    { w: "pelne", e: "W pełni", o: "ściany + dach + nowe okna" },
    { w: "nie_wiem", e: "Nie wiem" },
  ] },
  { pole: "paliwo", pytanie: "Czym ogrzewasz teraz i ile zużywasz rocznie?", podpowiedz: "Opcjonalne, ale daje najdokładniejszy wynik.", typ: "zuzycie" },
  { pole: "ogrzewanie", pytanie: "Jak ciepło trafia do pomieszczeń?", opcje: [
    { w: "grzejniki", e: "Grzejniki" }, { w: "podlogowka", e: "Ogrzewanie podłogowe" }, { w: "mieszane", e: "Mieszane" }, { w: "nie_wiem", e: "Nie wiem" },
  ] },
  { pole: "osoby", pytanie: "Ile osób mieszka w domu?", podpowiedz: "Potrzebne do doboru ciepłej wody (C.W.U.).", opcje: [
    { w: "1", e: "1" }, { w: "2", e: "2" }, { w: "3", e: "3" }, { w: "4", e: "4" }, { w: "5", e: "5" }, { w: "6", e: "6 i więcej" }, { w: "nie_wiem", e: "Nie wiem" },
  ] },
];

const paliwa = [
  { w: "wegiel", e: "Węgiel / ekogroszek", j: "t" }, { w: "drewno", e: "Drewno", j: "mp" }, { w: "pellet", e: "Pellet", j: "t" },
  { w: "gaz", e: "Gaz ziemny", j: "m³" }, { w: "olej", e: "Olej", j: "l" }, { w: "prad", e: "Prąd", j: "kWh" },
];

export function Kreator({ start }: { start: Dane }) {
  const router = useRouter();
  const [dane, setDane] = useState<Dane>(start);
  const [krok, setKrok] = useState(() => (start.kod && start.metraz && start.rok ? 3 : 0));
  const [blad, setBlad] = useState("");

  useEffect(() => {
    const zapis = localStorage.getItem(KLUCZ);
    if (zapis && !start.kod) {
      try {
        const z = JSON.parse(zapis) as { dane: Dane; krok: number };
        // Przywrócenie zapisanego postępu z localStorage (dostępne dopiero po hydratacji).
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setDane(z.dane);
        setKrok(Math.min(z.krok, kroki.length - 1));
      } catch {}
    }
  }, [start.kod]);

  useEffect(() => { localStorage.setItem(KLUCZ, JSON.stringify({ dane, krok })); }, [dane, krok]);

  // Klawiatura i czytniki ekranu: po przejściu do kolejnego pytania fokus trafia na jego treść
  // (kliknięty przycisk znika). Kroki z polem tekstowym ustawiają fokus w polu (autoFocus).
  const pytanieRef = useRef<HTMLHeadingElement>(null);
  const pierwszyKrok = useRef(true);
  useEffect(() => {
    if (pierwszyKrok.current) { pierwszyKrok.current = false; return; }
    if (kroki[krok].typ !== "kod" && kroki[krok].typ !== "liczba") pytanieRef.current?.focus();
  }, [krok]);

  const k = kroki[krok];
  const postep = useMemo(() => Math.round(((krok + 1) / kroki.length) * 100), [krok]);
  const ustaw = (pole: string, w: string) => setDane((d) => ({ ...d, [pole]: w }));

  const enterDalej = (e: React.KeyboardEvent<HTMLInputElement>) => { if (e.key === "Enter") { e.preventDefault(); dalej(); } };

  function dalej(nadpisz?: Dane) {
    const d = { ...dane, ...nadpisz };
    if (k.typ === "kod" && d.kod && !/^\d{2}-\d{3}$/.test(d.kod)) return setBlad("Wpisz kod w formacie 00-000.");
    setBlad("");
    if (krok < kroki.length - 1) { setDane(d); setKrok(krok + 1); return; }
    router.push(`/dobor/wynik?${new URLSearchParams(d).toString()}`);
  }

  return (
    <div className="karta mx-auto max-w-2xl p-5 md:p-8">
      <div className="mb-6">
        <div className="flex justify-between text-sm text-pomocniczy"><span>Krok {krok + 1} z {kroki.length}</span><span>{postep}%</span></div>
        <div className="mt-2 h-2 rounded-full bg-popiol" role="progressbar" aria-label="Postęp doboru" aria-valuenow={postep} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-2 rounded-full bg-plomien transition-all" style={{ width: `${postep}%` }} />
        </div>
      </div>

      <h2 ref={pytanieRef} tabIndex={-1} className="text-2xl">{k.pytanie}</h2>
      {k.podpowiedz && <p className="mt-2 text-pomocniczy">{k.podpowiedz}</p>}

      <div className="mt-6">
        {k.opcje && (
          <div className="grid gap-2 sm:grid-cols-2">
            {k.opcje.map((o) => (
              <button key={o.w} type="button" aria-pressed={dane[k.pole] === o.w} onClick={() => dalej({ [k.pole]: o.w })}
                className={`min-h-14 rounded-przycisk border px-4 py-3 text-left transition hover:border-plomien ${dane[k.pole] === o.w ? "border-zar bg-plomien/5" : "border-popiol bg-white"} ${o.w === "nie_wiem" ? "text-pomocniczy" : "font-semibold"}`}>
                {o.e}{o.o && <span className="block text-sm font-normal text-pomocniczy">{o.o}</span>}
              </button>
            ))}
          </div>
        )}
        {k.typ === "kod" && (
          <div>
            <label htmlFor="pole-kod" className="etykieta">Kod pocztowy</label>
            <input id="pole-kod" className="pole text-lg" inputMode="numeric" placeholder="00-000" value={dane.kod ?? ""} onChange={(e) => ustaw("kod", e.target.value)} onKeyDown={enterDalej} autoFocus />
          </div>
        )}
        {k.typ === "liczba" && (
          <div>
            <label htmlFor="pole-metraz" className="etykieta">Powierzchnia (m²)</label>
            <input id="pole-metraz" className="pole text-lg" type="number" inputMode="numeric" min={20} max={1000} value={dane.metraz ?? ""} onChange={(e) => ustaw("metraz", e.target.value)} onKeyDown={enterDalej} autoFocus />
          </div>
        )}
        {k.typ === "zuzycie" && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {paliwa.map((p) => (
                <button key={p.w} type="button" aria-pressed={dane.paliwo === p.w} onClick={() => ustaw("paliwo", p.w)}
                  className={`min-h-12 rounded-przycisk border px-3 font-semibold ${dane.paliwo === p.w ? "border-zar bg-plomien/5" : "border-popiol bg-white"}`}>{p.e}</button>
              ))}
            </div>
            {dane.paliwo && dane.paliwo !== "nie_wiem" && (
              <div>
                <label htmlFor="pole-zuzycie" className="etykieta">Roczne zużycie ({paliwa.find((p) => p.w === dane.paliwo)?.j})</label>
                <input id="pole-zuzycie" className="pole" type="number" inputMode="decimal" min={0} step="0.1" value={dane.zuzycie ?? ""} onChange={(e) => ustaw("zuzycie", e.target.value)} onKeyDown={enterDalej} />
              </div>
            )}
          </div>
        )}
        {blad && <p className="mt-3 text-sm font-semibold text-red-700" role="alert">{blad}</p>}
      </div>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <button type="button" className="przycisk-drugi" disabled={krok === 0} onClick={() => setKrok(Math.max(0, krok - 1))}><Ikona nazwa="wstecz" /> Wstecz</button>
        <div className="flex gap-2">
          {!k.opcje && <button type="button" className="przycisk-drugi" onClick={() => dalej({ [k.pole]: "nie_wiem", ...(k.typ === "zuzycie" ? { zuzycie: "" } : {}) })}>Nie wiem</button>}
          {!k.opcje && <button type="button" className="przycisk" onClick={() => dalej()}>{krok === kroki.length - 1 ? "Pokaż wynik" : "Dalej"} <Ikona nazwa="strzalka" /></button>}
        </div>
      </div>
      <p className="mt-6 text-xs text-pomocniczy">Postęp zapisuje się na tym urządzeniu. Chcesz dokładniej? Po wyniku możesz podać wysokość pomieszczeń, liczbę kondygnacji, typ grzejników i inne szczegóły.</p>
    </div>
  );
}
