"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { kwota } from "@/lib/format";
import { Demo, DoWeryfikacji } from "@/components/ui/Odznaka";
import { Uwaga } from "@/components/ui/Sekcja";
import type { KluczPracy } from "@/lib/cenniki/pozycje";
import type { PozycjaBom, StanKomina } from "@/lib/zestawy";
import { etykietaKlasy } from "@/lib/zestawy";
import type { Klasa, TakNie } from "@/lib/typy";
import { etykietaDotacji, parsujDochod, szacunekDotacji, type Gospodarstwo, type RegulaDotacjiWiersz } from "@/lib/dotacje/reguly";
import type { StatusPrzepisow } from "@/lib/antysmog/reguly";

export interface DaneKalkulatora {
  produkt: { slug: string; nazwa: string; kategoria: string; kategoriaNazwa: string; mocKw: number; cena: number; klasa: Klasa; demo: boolean };
  kod: string;
  woj: string;
  powiat: string;
  stawki: Record<KluczPracy, { kwota: number | null; czyj: string; demo: boolean }>;
  zestawy: Record<StanKomina, { osprzet: PozycjaBom[]; komin: PozycjaBom[]; zalecenia: PozycjaBom[]; doWeryfikacji: string[] }>;
  schemat: string | null;
  pracaMontazu: KluczPracy;
  domyslne: { rurMb: number; zakres: [number, number]; przebicia: number };
  instalator: string | null;
  /** Reguła dotacji obowiązująca dziś (już wybrana na serwerze) albo null. */
  regulaDotacji: RegulaDotacjiWiersz | null;
  listaZum: TakNie;
  /** Przepisy antysmogowe dla urządzenia w regionie klienta. */
  przepisy: { status: StatusPrzepisow; powod: string };
}

interface Linia { id: string; grupa: string; nazwa: string; ilosc: number; jednostka: string; cena: number | null; zrodlo?: string; uwaga?: string; demo?: boolean }

const typyGrzejnikow = [
  { klucz: "plytowy", etykieta: "płytowy" },
  { klucz: "drabinkowy", etykieta: "drabinkowy (łazienkowy)" },
  { klucz: "zeliwny", etykieta: "żeliwny / zabytkowy" },
  { klucz: "inny", etykieta: "inny / nie wiem" },
];
const etykietyKomina: Record<StanKomina, string> = { brak: "brak komina", bez_wkladu: "murowany bez wkładu", z_wkladem: "z wkładem", nie_wiem: "nie wiem" };

const liczba = (v: string, min = 0, max = 500) => { const n = Math.floor(Number(v)); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min; };

export function Kalkulator({ dane }: { dane: DaneKalkulatora }) {
  const { produkt: p, stawki } = dane;
  const solid = !p.kategoria.startsWith("pompa") && p.kategoria !== "klimatyzacja-split";
  const [prace, setPrace] = useState({ demontaz: true, montaz: true, przylaczenie: true, uruchomienie: true });
  const [rury, setRury] = useState(false);
  const [mb, setMb] = useState(String(dane.domyslne.rurMb));
  const [przebicia, setPrzebicia] = useState(String(dane.domyslne.przebicia));
  const [grzTyp, setGrzTyp] = useState("plytowy");
  const [grzLiczba, setGrzLiczba] = useState("0");
  const [komin, setKomin] = useState<StanKomina>("nie_wiem");
  const [zalecane, setZalecane] = useState<Record<string, boolean>>({});
  const [dochod, setDochod] = useState("");
  const [gosp, setGosp] = useState<Gospodarstwo>("wieloosobowe");

  const zest = dane.zestawy[solid ? komin : "z_wkladem"];

  const { linie, suma, brakCen } = useMemo(() => {
    const l: Linia[] = [];
    l.push({ id: "urz", grupa: "Urządzenie", nazwa: p.nazwa, ilosc: 1, jednostka: "szt.", cena: p.cena, demo: p.demo });
    for (const o of zest.osprzet) l.push({ id: `o-${o.nazwa}`, grupa: "Osprzęt wg schematu producenta", nazwa: o.nazwa, ilosc: o.ilosc, jednostka: o.jednostka, cena: o.cena, uwaga: o.uwaga, demo: o.demo });
    if (solid) for (const o of zest.komin) l.push({ id: `k-${o.nazwa}`, grupa: "Komin (wymagane przez producenta)", nazwa: o.nazwa, ilosc: o.ilosc, jednostka: o.jednostka, cena: o.cena, uwaga: o.uwaga, demo: o.demo });
    if (solid) for (const o of zest.zalecenia) if (zalecane[o.nazwa]) l.push({ id: `z-${o.nazwa}`, grupa: "Komin (zalecane, wybrane przez Ciebie)", nazwa: o.nazwa, ilosc: o.ilosc, jednostka: o.jednostka, cena: o.cena, uwaga: o.uwaga, demo: o.demo });
    const praca = (k: KluczPracy, nazwa: string, ilosc: number, jednostka: string, grupa = "Montaż i prace") => {
      const s = stawki[k];
      l.push({ id: `p-${k}`, grupa, nazwa, ilosc, jednostka, cena: s.kwota, zrodlo: s.czyj, demo: s.demo });
    };
    if (prace.demontaz) praca("demontaz", "Demontaż starego źródła ciepła", 1, "kpl.");
    if (prace.montaz) praca(dane.pracaMontazu, `Montaż: ${p.kategoriaNazwa.toLowerCase()}`, 1, "kpl.");
    if (prace.przylaczenie) praca("przylaczenie", "Przyłączenie do instalacji C.O.", 1, "kpl.");
    if (prace.uruchomienie) praca("uruchomienie", "Uruchomienie", 1, "kpl.");
    if (solid && zest.komin.some((k) => k.nazwa.toLowerCase().includes("wkład"))) praca("wklad", "Montaż wkładu kominowego", 1, "kpl.");
    if (rury) {
      praca("rury_mb", "Wymiana orurowania", liczba(mb, 0, 300), "mb");
      praca("przebicie", "Przebicia przez ścianę", liczba(przebicia, 0, 50), "szt.");
    }
    const n = liczba(grzLiczba, 0, 60);
    if (n > 0) {
      const t = typyGrzejnikow.find((x) => x.klucz === grzTyp)?.etykieta ?? "";
      l.push({ id: "g-urz", grupa: "Grzejniki", nazwa: `Grzejniki: ${t}`, ilosc: n, jednostka: "szt.", cena: null, uwaga: "Cen grzejników nie ma w bazie, wycena po kontakcie" });
      praca("grzejnik", "Montaż grzejnika", n, "szt.", "Grzejniki");
    }
    const znane = l.filter((x) => x.cena != null);
    return { linie: l, suma: znane.reduce((a, x) => a + (x.cena ?? 0) * x.ilosc, 0), brakCen: l.length - znane.length };
  }, [p, stawki, zest, solid, zalecane, prace, rury, mb, przebicia, grzTyp, grzLiczba, dane.pracaMontazu]);

  const grupy = Array.from(new Set(linie.map((x) => x.grupa)));
  const kompletna = brakCen === 0;
  const dochodLiczba = parsujDochod(dochod);
  const dochodBledny = dochod.trim() !== "" && dochodLiczba == null;
  const dotacja = szacunekDotacji(dane.regulaDotacji, {
    kategoria: p.kategoria, data: new Date(), zMontazem: prace.montaz, listaZum: dane.listaZum,
    dochodNaOsobe: dochodLiczba, gospodarstwo: gosp,
    koszt: kompletna ? suma : null,
  });

  const q = new URLSearchParams();
  if (dane.kod) q.set("kod", dane.kod);
  q.set("produkt", p.slug); q.set("kat", p.kategoria); q.set("wersja", p.klasa);
  if (solid) q.set("komin", komin);
  if (rury) { q.set("mb", String(liczba(mb, 0, 300))); q.set("przebicia", String(liczba(przebicia, 0, 50))); }
  if (liczba(grzLiczba, 0, 60) > 0) q.set("grzejniki", `${grzTyp}-${liczba(grzLiczba, 0, 60)}`);
  q.set("zrodlo", "kalkulator");

  const przelacz = (k: keyof typeof prace) => setPrace((s) => ({ ...s, [k]: !s[k] }));

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_440px]">
      <div className="space-y-5 print:hidden">
        <section className="karta p-5">
          <h2 className="text-lg">Wybrane urządzenie</h2>
          <p className="mt-2 font-semibold">{p.nazwa} {p.demo && <Demo />}</p>
          <p className="text-sm text-pomocniczy">{p.kategoriaNazwa} · moc {p.mocKw} kW · klasa {etykietaKlasy[p.klasa]}</p>
          {dane.schemat ? <p className="mt-2 text-sm text-pomocniczy">Osprzęt wg schematu: {dane.schemat}</p> : <div className="mt-2"><DoWeryfikacji /></div>}
          {dane.przepisy.status === "niedozwolone" && <div className="mt-3"><Uwaga rodzaj="ostrzezenie"><strong>Niedozwolone w Twoim regionie.</strong> Przepisy antysmogowe: {dane.przepisy.powod}. Nie polecamy tego urządzenia.</Uwaga></div>}
          {dane.przepisy.status === "do_weryfikacji" && <div className="mt-3"><Uwaga rodzaj="ostrzezenie">Przepisy antysmogowe: {dane.przepisy.powod}.</Uwaga></div>}
        </section>

        <fieldset className="karta p-5">
          <legend className="px-1 text-lg font-bold font-naglowek">1. Prace montażowe</legend>
          <div className="mt-2 space-y-2">
            {([["demontaz", "Demontaż starego źródła ciepła"], ["montaz", "Montaż nowego urządzenia"], ["przylaczenie", "Przyłączenie do instalacji C.O."], ["uruchomienie", "Uruchomienie"]] as const).map(([k, t]) => (
              <label key={k} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
                <input type="checkbox" checked={prace[k]} onChange={() => przelacz(k)} className="h-5 w-5 accent-zar" /> {t}
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="karta p-5">
          <legend className="px-1 text-lg font-bold font-naglowek">2. Orurowanie</legend>
          <label className="mt-2 flex min-h-11 cursor-pointer items-center gap-3 text-sm">
            <input type="checkbox" checked={rury} onChange={() => setRury((v) => !v)} className="h-5 w-5 accent-zar" /> Wymiana orurowania
          </label>
          {rury && (
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="mb" className="etykieta">Długość rur (mb)</label>
                <input id="mb" className="pole" type="number" min={0} max={300} value={mb} onChange={(e) => setMb(e.target.value)} />
                <p className="mt-1 text-xs text-pomocniczy">Typowo {dane.domyslne.zakres[0]}–{dane.domyslne.zakres[1]} mb, wartość domyślna ustawia nadzór techniczny. <Demo /></p>
              </div>
              <div>
                <label htmlFor="przebicia" className="etykieta">Liczba przebić przez ściany</label>
                <input id="przebicia" className="pole" type="number" min={0} max={50} value={przebicia} onChange={(e) => setPrzebicia(e.target.value)} />
              </div>
            </div>
          )}
        </fieldset>

        <fieldset className="karta p-5">
          <legend className="px-1 text-lg font-bold font-naglowek">3. Grzejniki</legend>
          <div className="mt-2 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="gtyp" className="etykieta">Typ grzejnika</label>
              <select id="gtyp" className="pole" value={grzTyp} onChange={(e) => setGrzTyp(e.target.value)}>
                {typyGrzejnikow.map((t) => <option key={t.klucz} value={t.klucz}>{t.etykieta}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="gliczba" className="etykieta">Liczba do wymiany</label>
              <input id="gliczba" className="pole" type="number" min={0} max={60} value={grzLiczba} onChange={(e) => setGrzLiczba(e.target.value)} />
            </div>
          </div>
          <p className="mt-2 text-xs text-pomocniczy">Ceny grzejników nie są w naszej bazie (wycena po kontakcie). Liczymy tylko montaż według stawki.</p>
        </fieldset>

        {solid && (
          <fieldset className="karta p-5">
            <legend className="px-1 text-lg font-bold font-naglowek">4. Komin</legend>
            <label htmlFor="komin" className="etykieta mt-2">Stan komina</label>
            <select id="komin" className="pole" value={komin} onChange={(e) => setKomin(e.target.value as StanKomina)}>
              {(Object.keys(etykietyKomina) as StanKomina[]).map((k) => <option key={k} value={k}>{etykietyKomina[k]}</option>)}
            </select>
            {zest.komin.length > 0 && <p className="mt-3 text-sm">Wymagane przez producenta, dodane automatycznie: {zest.komin.map((k) => k.nazwa).join(", ")}.</p>}
            {zest.zalecenia.length > 0 && (
              <div className="mt-3 space-y-2">
                <p className="text-sm font-semibold">Zalecane przez producenta (do zaznaczenia)</p>
                {zest.zalecenia.map((z) => (
                  <label key={z.nazwa} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
                    <input type="checkbox" checked={!!zalecane[z.nazwa]} onChange={() => setZalecane((s) => ({ ...s, [z.nazwa]: !s[z.nazwa] }))} className="h-5 w-5 accent-zar" /> {z.nazwa} ({kwota(z.cena)})
                  </label>
                ))}
              </div>
            )}
            {zest.doWeryfikacji.length > 0 && <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-pomocniczy">{zest.doWeryfikacji.map((t) => <li key={t}>{t}</li>)}</ul>}
          </fieldset>
        )}

        <fieldset className="karta p-5">
          <legend className="px-1 text-lg font-bold font-naglowek">{solid ? "5" : "4"}. Dotacja Czyste Powietrze</legend>
          <div className="mt-2 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="dochod" className="etykieta">Dochód na osobę (zł/mies.)</label>
              <input id="dochod" className="pole" inputMode="decimal" autoComplete="off" value={dochod} onChange={(e) => setDochod(e.target.value)} placeholder="np. 2500" aria-invalid={dochodBledny || undefined} aria-describedby={dochodBledny ? "dochod-blad" : undefined} />
              {dochodBledny && <p id="dochod-blad" className="mt-1 text-sm font-semibold text-red-700" role="alert">Liczba do 1 000 000 zł, najwyżej 2 miejsca po przecinku.</p>}
            </div>
            <div>
              <label htmlFor="gosp" className="etykieta">Gospodarstwo</label>
              <select id="gosp" className="pole" value={gosp} onChange={(e) => setGosp(e.target.value as Gospodarstwo)}>
                <option value="wieloosobowe">wieloosobowe</option>
                <option value="jednoosobowe">jednoosobowe</option>
              </select>
            </div>
          </div>
          <p className="mt-2 text-xs text-pomocniczy">Kwotę pokażemy tylko wtedy, gdy reguły programu są uzupełnione z dokumentów NFOŚiGW. Bez montażu zestaw domyślnie nie kwalifikuje się do dotacji.</p>
        </fieldset>
      </div>

      <aside className="lg:sticky lg:top-24 lg:self-start">
        <article className="karta overflow-hidden" aria-labelledby="wycena-naglowek">
          <div className="border-b border-ramka p-5">
            <h2 id="wycena-naglowek" className="text-xl">Wycena pozycja po pozycji</h2>
            <p className="text-sm text-pomocniczy">{p.nazwa}{dane.kod ? ` · kod ${dane.kod}` : ""}</p>
          </div>
          <div className="divide-y divide-ramka">
            {grupy.map((g) => (
              <div key={g} className="px-5 py-4">
                <p className="mb-2 text-xs font-semibold tracking-wide text-pomocniczy uppercase">{g}</p>
                <ul className="space-y-2">
                  {linie.filter((x) => x.grupa === g).map((x) => (
                    <li key={x.id} className="flex items-start justify-between gap-4 text-sm">
                      <span>
                        {x.nazwa}{x.ilosc > 1 && <span className="text-pomocniczy"> × {x.ilosc} {x.jednostka}</span>}{x.demo && <> <Demo /></>}
                        {x.uwaga && <span className="block text-xs text-pomocniczy">{x.uwaga}</span>}
                        {x.zrodlo && <span className="block text-xs text-pomocniczy">cennik: {x.zrodlo}</span>}
                      </span>
                      <span className="shrink-0 text-right font-semibold whitespace-nowrap">{kwota(x.cena == null ? null : x.cena * x.ilosc)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            <div className="space-y-2 px-5 py-4">
              {kompletna ? (
                <p className="flex justify-between"><span>Razem*</span><span className="font-naglowek text-xl font-extrabold">{kwota(suma)}</span></p>
              ) : (
                <>
                  <p className="flex justify-between"><span>Razem*</span><span className="font-naglowek text-lg font-extrabold">wycena po kontakcie</span></p>
                  <p className="flex justify-between text-sm text-pomocniczy"><span>Suma pozycji z ceną ({linie.length - brakCen} z {linie.length})</span><span className="font-semibold">{kwota(suma)}</span></p>
                </>
              )}
              <p className="flex justify-between text-dotacja"><span>Szacunek dotacji{dotacja.demo && <> <Demo /></>}</span><span className="font-semibold">{dotacja.kwota == null ? etykietaDotacji(dotacja) : `− ${kwota(dotacja.kwota)}`}</span></p>
              <p className="flex justify-between border-t border-ramka pt-2"><span className="font-semibold">Po dotacji*</span><span className="font-semibold">{kompletna && dotacja.kwota != null ? kwota(suma - dotacja.kwota) : kompletna && dotacja.status === "niekwalifikowane" ? kwota(suma) : "wycena po kontakcie"}</span></p>
              <p className="text-xs text-pomocniczy">Dotacja: {dotacja.powod}. <Link href="/dotacje" className="link">Więcej o dotacjach</Link></p>
              <p className="text-xs text-pomocniczy">* Szacunek. Wiążąca cena po weryfikacji instalatora.{dane.instalator ? ` Rekomendowany instalator dla powiatu: ${dane.instalator}.` : ""}</p>
            </div>
          </div>
          <div className="space-y-3 border-t border-ramka p-5 print:hidden">
            <button type="button" className="przycisk-drugi w-full" onClick={() => window.print()}>Pobierz wycenę PDF</button>
            <p className="-mt-1 text-center text-xs text-pomocniczy">W wersji pokazowej: wydruk strony do PDF. Wycena PDF z serwera w następnym etapie.</p>
            <Link href={`/zapytanie?${q.toString()}`} className="przycisk w-full">Wyślij do instalatora</Link>
          </div>
        </article>
        <div className="mt-4 print:hidden"><Uwaga>To szacunek na podstawie cenników i danych pokazowych. Nic nie jest sprzedawane bez weryfikacji konfiguracji przez instalatora.</Uwaga></div>
      </aside>
    </div>
  );
}
