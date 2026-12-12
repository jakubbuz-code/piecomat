"use client";

import { useEffect, useRef, useState } from "react";
import { Ikona } from "@/components/ui/Ikona";
import { Uwaga } from "@/components/ui/Sekcja";
import { Demo } from "@/components/ui/Odznaka";

const MAKS_MB = 10;
// Wstępne sprawdzenie w przeglądarce; serwer sprawdza sygnaturę pliku niezależnie od rozszerzenia.
const TYPY = ["image/jpeg", "image/png", "image/webp", "image/heic", "application/pdf"];
const ROZSZERZENIA = /\.(jpe?g|png|webp|heic|pdf)$/i;

const sugerowane = [
  "Kotłownia (całe pomieszczenie)",
  "Komin: wylot i przyłącze do kotła",
  "Tabliczka znamionowa starego kotła",
  "2–3 grzejniki",
  "Rachunki lub informacja o zużyciu paliwa",
  "Świadectwo energetyczne (opcjonalnie)",
];
const etapy = ["Przesłane", "Instalator sprawdza", "Zatwierdzone lub oględziny"];

interface Plik { id: number; file: File; url: string | null }
export interface PrzeslanyPlik { nazwa: string; status: string }

export function PrzesylanieZdjec({ numer, token, przeslane: poczatkowe = [] }: { numer: string | null; token: string | null; przeslane?: PrzeslanyPlik[] }) {
  const [pliki, setPliki] = useState<Plik[]>([]);
  const [bledy, setBledy] = useState<string[]>([]);
  const [wyslano, setWyslano] = useState(false);
  const [wysylanie, setWysylanie] = useState(false);
  const [przeslane, setPrzeslane] = useState<PrzeslanyPlik[]>(poczatkowe);

  async function wyslij() {
    if (!token) { setWyslano(true); return; }
    setWysylanie(true);
    const bl: string[] = [];
    const zostaja: Plik[] = [];
    for (const p of pliki) {
      const fd = new FormData();
      fd.append("t", token);
      fd.append("plik", p.file);
      try {
        const r = await fetch("/api/zdjecia", { method: "POST", body: fd });
        const j = (await r.json().catch(() => ({}))) as { blad?: string };
        if (r.ok) { setPrzeslane((s) => [...s, { nazwa: p.file.name, status: "do sprawdzenia" }]); if (p.url) URL.revokeObjectURL(p.url); }
        else { bl.push(j.blad ?? `${p.file.name}: nie udało się przesłać.`); zostaja.push(p); }
      } catch {
        bl.push(`${p.file.name}: błąd połączenia, spróbuj ponownie.`);
        zostaja.push(p);
      }
    }
    setPliki(zostaja);
    setBledy(bl);
    setWysylanie(false);
    setWyslano(true);
  }
  const adresy = useRef<string[]>([]);
  const licznik = useRef(0);

  useEffect(() => {
    const lista = adresy.current;
    return () => lista.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  function dodaj(e: React.ChangeEvent<HTMLInputElement>) {
    const wybrane = Array.from(e.target.files ?? []);
    const nowe: Plik[] = [];
    const bl: string[] = [];
    for (const f of wybrane) {
      const typOk = TYPY.includes(f.type) || (f.type === "" && ROZSZERZENIA.test(f.name));
      if (!typOk) { bl.push(`${f.name}: niedozwolony typ pliku (dozwolone: JPG, PNG, HEIC, PDF).`); continue; }
      if (f.size > MAKS_MB * 1024 * 1024) { bl.push(`${f.name}: plik większy niż ${MAKS_MB} MB.`); continue; }
      let url: string | null = null;
      if (f.type === "image/jpeg" || f.type === "image/png") { url = URL.createObjectURL(f); adresy.current.push(url); }
      licznik.current += 1;
      nowe.push({ id: licznik.current, file: f, url });
    }
    setBledy(bl);
    setWyslano(false);
    setPliki((s) => [...s, ...nowe]);
    e.target.value = "";
  }

  function usun(p: Plik) {
    if (p.url) { URL.revokeObjectURL(p.url); adresy.current = adresy.current.filter((u) => u !== p.url); }
    setPliki((s) => s.filter((x) => x.id !== p.id));
  }

  const aktywny = przeslane.length > 0 || (wyslano && !token) ? 1 : -1;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
      <div className="space-y-5">
        <section className="karta p-5">
          <h2 className="text-lg">Jakie zdjęcia będą pomocne</h2>
          <ul className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
            {sugerowane.map((s) => <li key={s} className="flex gap-2"><Ikona nazwa="zdjecie" className="mt-0.5 h-4 w-4 shrink-0 text-granat" />{s}</li>)}
          </ul>
        </section>

        <section className="karta p-5">
          <label htmlFor="pliki" className="etykieta">Wybierz pliki</label>
          <input id="pliki" type="file" multiple accept="image/jpeg,image/png,image/heic,application/pdf" onChange={dodaj} className="pole py-2.5" />
          <p className="mt-2 text-xs text-pomocniczy">JPG, PNG, WebP, HEIC lub PDF, do {MAKS_MB} MB na plik. {numer ? <>Numer zapytania: <strong>{numer}</strong>.</> : null}</p>
          {bledy.length > 0 && <ul className="mt-3 space-y-1 text-sm font-semibold text-red-700" role="alert">{bledy.map((b) => <li key={b}>{b}</li>)}</ul>}

          {pliki.length > 0 && (
            <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {pliki.map((p) => (
                <li key={p.id} className="rounded-2xl border border-ramka p-2">
                  <div className="flex aspect-square items-center justify-center overflow-hidden rounded-xl bg-biel text-pomocniczy">
                    {p.url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.url} alt={`Podgląd: ${p.file.name}`} className="h-full w-full object-cover" />
                    ) : (
                      <span className="flex flex-col items-center gap-1 text-xs"><Ikona nazwa="dokument" className="h-8 w-8" />{p.file.type === "application/pdf" ? "PDF" : "brak podglądu"}</span>
                    )}
                  </div>
                  <p className="mt-2 truncate text-xs font-semibold" title={p.file.name}>{p.file.name}</p>
                  <p className="text-xs text-pomocniczy">{(p.file.size / 1024 / 1024).toFixed(1)} MB</p>
                  <button type="button" onClick={() => usun(p)} className="mt-1 min-h-9 text-xs font-semibold text-granat underline underline-offset-4">Usuń</button>
                </li>
              ))}
            </ul>
          )}

          <button type="button" className="przycisk mt-5 w-full" disabled={pliki.length === 0 || wysylanie} onClick={wyslij}>{wysylanie ? "Przesyłanie…" : `Prześlij zdjęcia (${pliki.length})`}</button>
          {wyslano && !token && <div className="mt-3" role="status"><Uwaga rodzaj="ostrzezenie">Wersja pokazowa: pliki nie zostały wysłane ani zapisane. Zostają tylko w Twojej przeglądarce.</Uwaga></div>}
          {wyslano && token && bledy.length === 0 && <p className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800" role="status">Przesłano. Instalator sprawdzi pliki.</p>}
          {przeslane.length > 0 && (
            <div className="mt-5 border-t border-ramka pt-4">
              <h3 className="text-sm font-semibold">Przesłane pliki ({przeslane.length})</h3>
              <ul className="mt-2 space-y-1 text-sm">{przeslane.map((p, i) => <li key={i} className="flex justify-between gap-3"><span className="truncate">{p.nazwa}</span><span className="shrink-0 text-pomocniczy">{p.status}</span></li>)}</ul>
            </div>
          )}
        </section>
      </div>

      <aside className="karta h-fit p-5">
        <div className="flex items-center gap-2"><h2 className="text-lg">Status weryfikacji</h2>{!token && <Demo />}</div>
        <ol className="mt-4 space-y-4">
          {etapy.map((e, i) => (
            <li key={e} className="flex items-start gap-3 text-sm">
              <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-naglowek text-xs font-extrabold ${i <= aktywny ? "bg-granat text-biel" : "border border-popiol bg-white text-pomocniczy"}`}>{i + 1}</span>
              <span className={i <= aktywny ? "font-semibold" : "text-pomocniczy"}>{e}</span>
            </li>
          ))}
        </ol>
        <p className="mt-4 text-xs text-pomocniczy">Dopiero zatwierdzona przez instalatora konfiguracja może zostać opłacona.</p>
      </aside>
    </div>
  );
}
