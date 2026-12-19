import Link from "next/link";
import { Logo } from "@/components/Logo";
import { Ikona } from "@/components/ui/Ikona";
import { akcjaWylogowania } from "@/app/logowanie/akcje";
import { trybDemo } from "@/lib/demo/tryb";
import type { Sesja } from "@/lib/sesja";

export interface PozycjaMenu { href: string; etykieta: string; licznik?: number }

/** Wspólna powłoka paneli: menu boczne (desktop) / rozwijane (telefon). */
export function Powloka({ tytul, menu, sesja, children }: { tytul: string; menu: PozycjaMenu[]; sesja: Sesja; children: React.ReactNode }) {
  const lista = (
    <ul className="space-y-0.5">
      {menu.map((m) => (
        <li key={m.href}>
          <Link href={m.href} className="flex items-center justify-between rounded-xl px-3 py-2 text-sm font-medium text-biel/80 hover:bg-white/10 hover:text-biel">
            {m.etykieta}
            {m.licznik ? <span className="rounded-full bg-plomien px-2 text-xs font-bold text-white">{m.licznik}</span> : null}
          </Link>
        </li>
      ))}
    </ul>
  );
  return (
    <div className="min-h-dvh bg-biel lg:grid lg:grid-cols-[260px_1fr]">
      <a href="#tresc-panelu" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:rounded-przycisk focus:bg-white focus:px-4 focus:py-3 focus:font-semibold focus:text-granat focus:shadow-lg">Przejdź do treści</a>
      <aside className="hidden bg-granat p-4 lg:block">
        <Link href="/"><Logo wariant="ciemne" /></Link>
        <p className="mt-6 mb-2 px-3 text-xs font-semibold tracking-wide text-biel/50 uppercase">{tytul}</p>
        <nav aria-label={tytul}>{lista}</nav>
      </aside>
      <div className="min-w-0">
        <header className="flex items-center justify-between gap-3 border-b border-ramka bg-white px-4 py-3">
          <details className="relative lg:hidden">
            <summary className="flex h-10 w-10 cursor-pointer list-none items-center justify-center rounded-xl border border-ramka" aria-label="Menu panelu"><Ikona nazwa="menu" /></summary>
            <nav className="absolute left-0 z-50 mt-2 w-72 rounded-2xl bg-granat p-3 shadow-xl" aria-label={tytul}>{lista}</nav>
          </details>
          <p className="truncate text-sm text-pomocniczy">{trybDemo() && <span className="rounded bg-granat px-1.5 py-0.5 text-xs font-bold text-biel">DEMO</span>} {tytul}</p>
          <div className="flex items-center gap-3 text-sm">
            <span className="hidden font-semibold sm:inline">{sesja.imie}</span>
            <form action={akcjaWylogowania}><button className="flex items-center gap-1 rounded-xl border border-ramka px-3 py-2 font-medium" title="Wyloguj"><Ikona nazwa="wyloguj" className="h-4 w-4" /> Wyloguj</button></form>
          </div>
        </header>
        <main id="tresc-panelu" tabIndex={-1} className="p-4 md:p-8">{children}</main>
      </div>
    </div>
  );
}

export function TytulPanelu({ tytul, opis, akcje }: { tytul: string; opis?: string; akcje?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div><h1 className="text-2xl md:text-3xl">{tytul}</h1>{opis && <p className="mt-1 text-pomocniczy">{opis}</p>}</div>
      {akcje}
    </div>
  );
}

/** Tabela przewijana poziomo na telefonie. */
export function Tabela({ naglowki, children }: { naglowki: string[]; children: React.ReactNode }) {
  return (
    <div className="karta relative overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-sm [&_td:first-child]:whitespace-nowrap [&_th]:whitespace-nowrap">
        <thead className="border-b border-ramka bg-biel/60 text-xs tracking-wide text-pomocniczy uppercase">
          <tr>{naglowki.map((n) => <th key={n} className="px-4 py-3 font-semibold">{n}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-ramka">{children}</tbody>
      </table>
    </div>
  );
}

export function Kafel({ etykieta, wartosc, opis }: { etykieta: string; wartosc: React.ReactNode; opis?: string }) {
  return (
    <div className="karta p-5">
      <p className="text-sm text-pomocniczy">{etykieta}</p>
      <p className="mt-1 font-naglowek text-3xl font-extrabold">{wartosc}</p>
      {opis && <p className="mt-1 text-xs text-pomocniczy">{opis}</p>}
    </div>
  );
}
