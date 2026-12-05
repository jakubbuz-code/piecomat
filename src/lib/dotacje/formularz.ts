/**
 * Odczyt formularzy panelu nadzoru (reguły dotacji, przepisy antysmogowe) – czyste funkcje, walidacja zod.
 * Puste pole = null („do uzupełnienia”), nigdy 0.
 */
import { DaneRegulyDotacji, etykietyPoziomow, poziomy } from "./reguly";
import { TrescRegulyAntysmogowej, paliwa } from "@/lib/antysmog/reguly";

type Pola = Record<string, string>;
export type Wynik<T> = { ok: true; wartosc: T } | { ok: false; blad: string };

export const polaZFormData = (f: FormData): Pola =>
  Object.fromEntries([...f.entries()].filter(([, v]) => typeof v === "string").map(([k, v]) => [k, String(v)]));

/** Liczba z pola: puste = null; dopuszczamy 0. */
export function liczbaZPola(tekst: string | undefined, o: { max: number; etykieta: string }): Wynik<number | null> {
  const t = (tekst ?? "").replace(/[\s ]/g, "").replace(",", ".");
  if (t === "") return { ok: true, wartosc: null };
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return { ok: false, blad: `${o.etykieta}: liczba nieujemna, najwyżej 2 miejsca po przecinku, albo puste pole.` };
  const n = Number(t);
  if (n > o.max) return { ok: false, blad: `${o.etykieta}: najwyżej ${o.max.toLocaleString("pl-PL")}.` };
  return { ok: true, wartosc: n };
}

/** Północ danego dnia w czasie polskim (pole typu date: RRRR-MM-DD). Puste = null. */
export function dataZPola(tekst: string | undefined, etykieta: string): Wynik<Date | null> {
  const t = (tekst ?? "").trim();
  if (t === "") return { ok: true, wartosc: null };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) return { ok: false, blad: `${etykieta}: niepoprawna data.` };
  const utc = new Date(`${t}T00:00:00Z`);
  // Odrzucamy nieistniejące dni (np. 2027-02-31), które Date przesunąłby na następny miesiąc.
  if (Number.isNaN(utc.getTime()) || utc.toISOString().slice(0, 10) !== t) return { ok: false, blad: `${etykieta}: niepoprawna data.` };
  const naStrefe = (tz: string) => new Date(utc.toLocaleString("en-US", { timeZone: tz })).getTime();
  return { ok: true, wartosc: new Date(utc.getTime() - (naStrefe("Europe/Warsaw") - naStrefe("UTC"))) };
}

export function okresZPol(p: Pola): Wynik<{ obowiazujeOd: Date | null; obowiazujeDo: Date | null }> {
  const od = dataZPola(p.obowiazujeOd, "Obowiązuje od");
  if (!od.ok) return od;
  const d = dataZPola(p.obowiazujeDo, "Obowiązuje do");
  if (!d.ok) return d;
  if (od.wartosc && d.wartosc && d.wartosc <= od.wartosc) return { ok: false, blad: "Data „do” musi być późniejsza niż data „od”." };
  return { ok: true, wartosc: { obowiazujeOd: od.wartosc, obowiazujeDo: d.wartosc } };
}

const tekstLubNull = (t: string | undefined) => {
  const x = (t ?? "").trim();
  return x === "" ? null : x;
};

/** Formularz reguły dotacji → DaneRegulyDotacji. Nazwy pól: prog_<poziom>_<w|j>, kwota_<kat>_<poziom>, proc_<kat>_<poziom>, zum_<kat>. */
export function daneRegulyZFormularza(p: Pola, kategorie: { slug: string; nazwa: string }[]): Wynik<DaneRegulyDotacji> {
  const progi: Record<string, Record<string, number | null>> = {};
  for (const poz of poziomy) {
    const w = liczbaZPola(p[`prog_${poz}_w`], { max: 1_000_000, etykieta: `Próg (${etykietyPoziomow[poz]}, wieloosobowe)` });
    if (!w.ok) return w;
    const j = liczbaZPola(p[`prog_${poz}_j`], { max: 1_000_000, etykieta: `Próg (${etykietyPoziomow[poz]}, jednoosobowe)` });
    if (!j.ok) return j;
    progi[poz] = { maksDochodWieloosobowe: w.wartosc, maksDochodJednoosobowe: j.wartosc };
  }
  const kwoty: Record<string, Record<string, { kwotaMax: number | null; procentKosztow: number | null }>> = {};
  for (const k of kategorie) {
    const wpis: Record<string, { kwotaMax: number | null; procentKosztow: number | null }> = {};
    let cokolwiek = false;
    for (const poz of poziomy) {
      const kw = liczbaZPola(p[`kwota_${k.slug}_${poz}`], { max: 10_000_000, etykieta: `Kwota maks. (${k.nazwa}, ${etykietyPoziomow[poz]})` });
      if (!kw.ok) return kw;
      const pr = liczbaZPola(p[`proc_${k.slug}_${poz}`], { max: 100, etykieta: `Intensywność % (${k.nazwa}, ${etykietyPoziomow[poz]})` });
      if (!pr.ok) return pr;
      wpis[poz] = { kwotaMax: kw.wartosc, procentKosztow: pr.wartosc };
      if (kw.wartosc != null || pr.wartosc != null) cokolwiek = true;
    }
    if (cokolwiek) kwoty[k.slug] = wpis;
  }
  const w = DaneRegulyDotacji.safeParse({
    progi,
    kwoty,
    wymagaListyZum: kategorie.filter((k) => p[`zum_${k.slug}`] === "on").map((k) => k.slug),
    zestawBezMontazuKwalifikowany: p.bezMontazu === "on",
    inneWymagania: tekstLubNull(p.inneWymagania),
    zrodloUrl: tekstLubNull(p.zrodloUrl),
  });
  if (!w.success) {
    const progi = w.error.issues.find((i) => i.path[0] === "progi" && i.code === "custom");
    if (progi) return { ok: false, blad: progi.message };
    return { ok: false, blad: w.error.issues.some((i) => i.path.includes("zrodloUrl")) ? "Źródło: podaj pełny adres http(s)://… albo zostaw puste." : "Niepoprawne dane reguły – sprawdź pola." };
  }
  return { ok: true, wartosc: w.data };
}

/** Formularz reguły antysmogowej → TrescRegulyAntysmogowej. Pola: kat_<slug>, paliwo_<p>, ekoprojekt (tak/nie/""), … */
export function trescZFormularza(p: Pola, kategorie: { slug: string }[]): Wynik<TrescRegulyAntysmogowej> {
  const w = TrescRegulyAntysmogowej.safeParse({
    zakazaneKategorie: kategorie.filter((k) => p[`kat_${k.slug}`] === "on").map((k) => k.slug),
    zakazanePaliwa: paliwa.filter((x) => p[`paliwo_${x}`] === "on"),
    wymagaEkoprojektu: p.ekoprojekt === "tak" ? true : p.ekoprojekt === "nie" ? false : null,
    wymaganaKlasa: tekstLubNull(p.wymaganaKlasa),
    nazwaUchwaly: tekstLubNull(p.nazwaUchwaly),
    opis: tekstLubNull(p.opis),
    zrodloUrl: tekstLubNull(p.zrodloUrl),
  });
  if (!w.success) {
    const pole = String(w.error.issues[0]?.path[0] ?? "");
    const nazwy: Record<string, string> = { zrodloUrl: "Źródło: podaj pełny adres http(s)://… albo zostaw puste.", opis: "Opis: najwyżej 4000 znaków.", nazwaUchwaly: "Nazwa uchwały: najwyżej 300 znaków.", wymaganaKlasa: "Wymagana klasa: najwyżej 200 znaków." };
    return { ok: false, blad: nazwy[pole] ?? "Niepoprawne dane reguły – sprawdź pola." };
  }
  return { ok: true, wartosc: w.data };
}
