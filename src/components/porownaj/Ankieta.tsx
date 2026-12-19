"use client";

import { useState } from "react";
import Link from "next/link";
import { kategoria } from "@/lib/demo/katalog";
import { Ikona } from "@/components/ui/Ikona";
import { Odznaka } from "@/components/ui/Odznaka";

type Odp = "tak" | "nie" | "nie_wiem";
type Priorytet = "zakup" | "uzytkowanie" | "wygoda";
interface Odpowiedzi { gaz?: Odp; miejsce?: Odp; dosypywanie?: Odp; fazy?: Odp; priorytet?: Priorytet }

const pytania = [
  { klucz: "gaz", tekst: "Czy gaz sieciowy jest doprowadzony do Twojej działki?", opcje: [["tak", "Tak"], ["nie", "Nie"], ["nie_wiem", "Nie wiem"]] },
  { klucz: "miejsce", tekst: "Czy masz miejsce na kotłownię i skład opału (pellet, drewno)?", opcje: [["tak", "Tak"], ["nie", "Nie"], ["nie_wiem", "Nie wiem"]] },
  { klucz: "dosypywanie", tekst: "Czy jesteś gotów regularnie dosypywać lub dokładać paliwo?", opcje: [["tak", "Tak, to mi nie przeszkadza"], ["nie", "Nie, chcę bez obsługi"], ["nie_wiem", "Nie wiem"]] },
  { klucz: "fazy", tekst: "Czy w domu jest zasilanie trójfazowe?", opcje: [["tak", "Tak"], ["nie", "Nie"], ["nie_wiem", "Nie wiem"]] },
  { klucz: "priorytet", tekst: "Co jest dla Ciebie najważniejsze?", opcje: [["zakup", "Niski koszt zakupu"], ["uzytkowanie", "Niski koszt użytkowania"], ["wygoda", "Wygoda"]] },
] as const;

interface Wynik { slug: string; punkty: number; powody: string[]; uwagi: string[] }

/**
 * Proste, jawne reguły punktowe. To podpowiedź, nie dobór: konkretne urządzenie i moc dobieramy w kolejnym kroku.
 * „nie wiem” nie zmienia punktacji (dodajemy tylko uwagę), żeby niczego nie zgadywać.
 */
export function rekomenduj(o: Odpowiedzi): Wynik[] {
  const w: Wynik[] = [
    { slug: "pompa-ciepla-powietrze-woda", punkty: 0, powody: [], uwagi: [] },
    { slug: "kociol-pellet", punkty: 0, powody: [], uwagi: [] },
    { slug: "kociol-zgazowujacy-drewno", punkty: 0, powody: [], uwagi: [] },
    { slug: "kociol-gazowy", punkty: 0, powody: [], uwagi: [] },
  ];
  const [pompa, pellet, drewno, gaz] = w;
  const dodaj = (x: Wynik, pkt: number, powod: string) => { x.punkty += pkt; x.powody.push(powod); };

  // 1. Gaz sieciowy
  if (o.gaz === "tak") dodaj(gaz, 3, "masz gaz sieciowy na działce, więc nie potrzebujesz zbiornika");
  else if (o.gaz === "nie") gaz.punkty -= 100;
  else gaz.uwagi.push("sprawdź, czy da się uzyskać przyłącze gazu");
  gaz.uwagi.push("kotły gazowe nie są wspierane w programie Czyste Powietrze");

  // 2. Miejsce
  if (o.miejsce === "tak") { dodaj(pellet, 1, "masz miejsce na kotłownię i skład pelletu"); dodaj(drewno, 1, "masz miejsce na kotłownię i skład drewna"); }
  else if (o.miejsce === "nie") { dodaj(pompa, 2, "nie wymaga składu opału ani dużej kotłowni"); dodaj(gaz, 1, "mała kotłownia wystarczy"); pellet.punkty -= 2; drewno.punkty -= 2; }

  // 3. Dosypywanie paliwa
  if (o.dosypywanie === "tak") { dodaj(drewno, 2, "ręczny załadunek drewna Ci nie przeszkadza"); dodaj(pellet, 1, "obsługa kotła jest dla Ciebie akceptowalna"); }
  else if (o.dosypywanie === "nie") { dodaj(pompa, 2, "pracuje automatycznie, bez obsługi paliwa"); dodaj(gaz, 1, "pracuje automatycznie"); drewno.punkty -= 3; pellet.punkty -= 1; }

  // 4. Zasilanie
  if (o.fazy === "tak") dodaj(pompa, 1, "zasilanie 3-fazowe pasuje do większych modeli pomp ciepła");
  else if (o.fazy === "nie") pompa.uwagi.push("część modeli pomp wymaga 3 faz; filtruj „bez wymogu 3 faz”");
  else pompa.uwagi.push("sprawdź w rozdzielni, czy masz 3 fazy; część pomp tego wymaga");

  // 5. Priorytet
  if (o.priorytet === "zakup") { dodaj(gaz, 1, "zwykle najniższy koszt zakupu urządzenia"); dodaj(drewno, 1, "kocioł na paliwo stałe bywa tańszy od pompy ciepła"); pompa.punkty -= 1; }
  if (o.priorytet === "uzytkowanie") { dodaj(pompa, 2, "niski koszt użytkowania, szczególnie z fotowoltaiką"); dodaj(drewno, 1, "tanie paliwo, jeśli masz dostęp do drewna"); }
  if (o.priorytet === "wygoda") { dodaj(pompa, 2, "najwygodniejsza w codziennym użytkowaniu"); dodaj(gaz, 1, "bez składu i dosypywania paliwa"); dodaj(pellet, 1, "paliwo podawane automatycznie"); }

  return w.filter((x) => x.punkty > -50).sort((a, b) => b.punkty - a.punkty).slice(0, 3);
}

export function Ankieta() {
  const [odp, setOdp] = useState<Odpowiedzi>({});
  const [wyslano, setWyslano] = useState(false);
  const kompletne = pytania.every((p) => odp[p.klucz] != null);
  const wyniki = wyslano ? rekomenduj(odp) : [];

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_1fr]">
      <form
        className="space-y-6"
        onSubmit={(e) => { e.preventDefault(); if (kompletne) setWyslano(true); }}
        aria-label="Ankieta: nie wiem, co wybrać"
      >
        {pytania.map((p, i) => (
          <fieldset key={p.klucz} className="karta p-5">
            <legend className="px-1 font-naglowek text-lg font-extrabold"><span className="liczba text-pomocniczy">{i + 1}.</span> {p.tekst}</legend>
            <div className="mt-3 flex flex-wrap gap-2">
              {p.opcje.map(([wartosc, etykieta]) => {
                const wybrane = odp[p.klucz] === wartosc;
                return (
                  <label key={wartosc} className={`flex min-h-12 cursor-pointer items-center gap-2 rounded-przycisk border px-4 text-sm font-semibold has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-plomien has-focus-visible:outline-solid ${wybrane ? "border-granat bg-granat text-biel" : "border-popiol bg-white"}`}>
                    <input type="radio" className="sr-only" name={p.klucz} value={wartosc} checked={wybrane} onChange={() => { setOdp((s) => ({ ...s, [p.klucz]: wartosc })); setWyslano(false); }} />
                    {etykieta}
                  </label>
                );
              })}
            </div>
          </fieldset>
        ))}
        <button type="submit" className="przycisk w-full sm:w-auto" disabled={!kompletne} aria-disabled={!kompletne}>Pokaż rekomendacje</button>
        {!kompletne && <p className="text-sm text-pomocniczy">Odpowiedz na wszystkie pytania. „Nie wiem” też jest odpowiedzią.</p>}
      </form>

      <section aria-live="polite" className="space-y-4 lg:sticky lg:top-24 lg:self-start">
        {!wyslano ? (
          <div className="karta p-6 text-pomocniczy">
            <Ikona nazwa="pytanie" className="h-8 w-8" />
            <p className="mt-3">Tu pojawią się rekomendowane kategorie z krótkim uzasadnieniem.</p>
          </div>
        ) : (
          <>
            <h2 className="text-2xl">Warto sprawdzić</h2>
            {wyniki.map((w, i) => {
              const k = kategoria(w.slug);
              if (!k) return null;
              return (
                <article key={w.slug} className="karta p-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-biel text-granat"><Ikona nazwa={k.ikona} /></span>
                    <h3 className="text-lg">{i + 1}. {k.nazwa}</h3>
                    {i === 0 && <Odznaka rodzaj="ok">najlepiej pasuje</Odznaka>}
                  </div>
                  {w.powody.length > 0 ? (
                    <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">{w.powody.map((p) => <li key={p}>{p}</li>)}</ul>
                  ) : <p className="mt-3 text-sm text-pomocniczy">Bez wyraźnych argumentów za ani przeciw przy tych odpowiedziach.</p>}
                  {w.uwagi.length > 0 && <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-pomocniczy">{w.uwagi.map((u) => <li key={u}>{u}</li>)}</ul>}
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Link href="/dobor" className="przycisk">Dobierz do mojego domu</Link>
                    <Link href={`/porownaj/${k.slug}`} className="przycisk-drugi">Porównaj urządzenia</Link>
                  </div>
                </article>
              );
            })}
            <p className="text-sm"><Link href="/porownaj/zrodla-ciepla" className="link">Porównaj te technologie dla swojego domu</Link></p>
            <p className="text-xs text-pomocniczy">To prosta podpowiedź na podstawie Twoich odpowiedzi, nie dobór ani oferta. Moc i konkretne urządzenie dobierzemy w kolejnym kroku.</p>
          </>
        )}
      </section>
    </div>
  );
}
