"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { KLUCZ_SCHOWKA, PUSTY_SCHOWEK, dodaj, odczytaj, takieSame, usun, zAdresu, type PozycjaSchowka, type StanSchowka, type WynikDodania } from "@/lib/porownanie/schowek";
import { MAKS_POROWNANIA, adresPorownania } from "@/lib/porownanie/modele";
import { zdarzenie } from "./zdarzenie";

// ───────── magazyn (localStorage + powiadamianie komponentów na stronie i w innych kartach) ─────────

const ZMIANA = "pcm:porownanie";
let pamiec: { tekst: string | null; stan: StanSchowka } = { tekst: null, stan: PUSTY_SCHOWEK };

function czytaj(): StanSchowka {
  let tekst: string | null = null;
  try { tekst = window.localStorage.getItem(KLUCZ_SCHOWKA); } catch { /* tryb prywatny */ }
  if (tekst !== pamiec.tekst) pamiec = { tekst, stan: odczytaj(tekst) };
  return pamiec.stan;
}

function zapisz(stan: StanSchowka) {
  try { window.localStorage.setItem(KLUCZ_SCHOWKA, JSON.stringify(stan)); } catch { /* brak miejsca / tryb prywatny */ }
  window.dispatchEvent(new Event(ZMIANA));
  // Wybór także w adresie listy kategorii (?porownaj=), żeby link do listy z zaznaczeniem dało się udostępnić.
  const u = new URL(window.location.href);
  if (u.pathname.startsWith("/porownaj/") && u.pathname !== "/porownaj/modele") {
    if (stan.pozycje.length) u.searchParams.set("porownaj", stan.pozycje.map((p) => p.slug).join(","));
    else u.searchParams.delete("porownaj");
    window.history.replaceState(window.history.state, "", u.pathname + u.search + u.hash);
  }
}

function subskrybuj(f: () => void) {
  const naStorage = (e: StorageEvent) => { if (e.key === KLUCZ_SCHOWKA) f(); };
  window.addEventListener(ZMIANA, f);
  window.addEventListener("storage", naStorage);
  return () => { window.removeEventListener(ZMIANA, f); window.removeEventListener("storage", naStorage); };
}

export function useSchowek() {
  const stan = useSyncExternalStore(subskrybuj, czytaj, () => PUSTY_SCHOWEK);
  return {
    stan,
    dodaj: (p: PozycjaSchowka): WynikDodania => {
      const w = dodaj(czytaj(), p);
      if (w.wynik !== "juz_jest" && w.wynik !== "pelny") { zapisz(w.stan); zdarzenie("dodaj_do_porownania", { slug: p.slug, kategoria: p.kategoria, liczba: w.stan.pozycje.length }); }
      return w.wynik;
    },
    usun: (slug: string) => { zapisz(usun(czytaj(), slug)); zdarzenie("usun_z_porownania", { slug }); },
    wyczysc: () => zapisz(PUSTY_SCHOWEK),
  };
}

/** Ustawia schowek na modele z adresu (np. otwarty link do porównania lub lista z ?porownaj=). */
export function UstawSchowek({ pozycje }: { pozycje: PozycjaSchowka[] }) {
  const klucz = pozycje.map((p) => p.slug).join(",");
  useEffect(() => {
    if (!pozycje.length) return;
    const nowy = zAdresu(pozycje);
    if (!takieSame(nowy, czytaj())) zapisz(nowy);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- tylko przy zmianie listy slugów
  }, [klucz]);
  return null;
}

// ───────── przycisk „Dodaj do porównania” ─────────

const KOMUNIKATY: Partial<Record<WynikDodania, string>> = {
  pelny: `Porównujesz już ${MAKS_POROWNANIA} modele – usuń jeden z paska na dole.`,
  nowa_kategoria: "Porównujemy tylko modele z jednej kategorii – zaczęliśmy nowe porównanie.",
};

export function PrzyciskPorownania({ p, maly = false }: { p: PozycjaSchowka; maly?: boolean }) {
  const { stan, dodaj: dodajDo, usun: usunZ } = useSchowek();
  const [komunikat, setKomunikat] = useState<string | null>(null);
  const jest = stan.pozycje.some((x) => x.slug === p.slug);
  const pelny = !jest && stan.pozycje.length >= MAKS_POROWNANIA && stan.kategoria === p.kategoria;
  return (
    <div className="min-w-0">
      <button
        type="button"
        aria-pressed={jest}
        onClick={() => {
          if (jest) { usunZ(p.slug); setKomunikat(null); return; }
          const w = dodajDo(p);
          setKomunikat(KOMUNIKATY[w] ?? null);
        }}
        className={`inline-flex min-h-11 items-center gap-2 rounded-przycisk border px-3 text-sm font-semibold transition-colors ${
          jest ? "border-granat bg-granat text-white" : pelny ? "border-popiol bg-white text-pomocniczy" : "border-granat/25 bg-white text-granat hover:border-granat/50"
        } ${maly ? "" : "w-full justify-center sm:w-auto"}`}
      >
        <span aria-hidden className={`flex h-5 w-5 items-center justify-center rounded border text-xs ${jest ? "border-white bg-white text-granat" : "border-current"}`}>{jest ? "✓" : "+"}</span>
        {jest ? "W porównaniu" : "Dodaj do porównania"}
        <span className="sr-only"> {p.nazwa}</span>
      </button>
      {komunikat && <p role="status" className="mt-1 text-xs text-pomocniczy">{komunikat}</p>}
    </div>
  );
}

// ───────── pływający pasek porównania ─────────

/**
 * Pasek na dole ekranu, gdy w schowku jest choć jeden model: miniatury nazw (przewijane na telefonie),
 * „Porównaj (n)” – aktywne od 2 modeli. `wyzej` – gdy na stronie jest już pasek ofert na telefonie.
 */
export function PasekPorownania({ wyzej = false }: { wyzej?: boolean }) {
  const { stan, usun: usunZ, wyczysc } = useSchowek();
  if (!stan.pozycje.length) return null;
  const n = stan.pozycje.length;
  return (
    <div
      role="region"
      aria-label="Porównanie modeli"
      className={`fixed inset-x-0 z-40 border-t border-ramka bg-white/95 shadow-[0_-4px_16px_rgba(0,0,0,0.08)] backdrop-blur print:hidden ${wyzej ? "bottom-[4.25rem] lg:bottom-0" : "bottom-0"}`}
    >
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2.5">
        <p className="min-w-0 flex-1 text-sm font-semibold sm:hidden">W porównaniu: {n} z {MAKS_POROWNANIA}<span className="block truncate text-xs font-normal text-pomocniczy">{stan.pozycje.map((p) => p.nazwa).join(", ")}</span></p>
        <p className="hidden shrink-0 text-sm font-semibold md:block">Porównanie {n}/{MAKS_POROWNANIA}</p>
        <ul className="hidden min-w-0 flex-1 gap-2 overflow-x-auto py-1 [scrollbar-width:none] sm:flex">
          {stan.pozycje.map((p) => (
            <li key={p.slug} className="flex shrink-0 items-center gap-1 rounded-full border border-ramka bg-biel py-1 pr-1 pl-3 text-xs font-semibold">
              <span className="max-w-[9rem] truncate sm:max-w-[14rem]">{p.nazwa}</span>
              <button type="button" onClick={() => usunZ(p.slug)} className="flex h-7 w-7 items-center justify-center rounded-full text-pomocniczy hover:bg-popiol" aria-label={`Usuń ${p.nazwa} z porównania`}>×</button>
            </li>
          ))}
        </ul>
        <button type="button" onClick={wyczysc} className="hidden shrink-0 text-xs font-semibold text-pomocniczy hover:underline sm:block">wyczyść</button>
        {n >= 2 ? (
          <Link href={adresPorownania(stan.pozycje.map((p) => p.slug))} onClick={() => zdarzenie("otworz_porownanie", { kategoria: stan.kategoria ?? undefined, liczba: n })} className="przycisk min-h-11 shrink-0 px-4 text-sm">
            Porównaj ({n})
          </Link>
        ) : (
          <span className="shrink-0 text-xs text-pomocniczy">dodaj jeszcze 1 model</span>
        )}
      </div>
    </div>
  );
}
