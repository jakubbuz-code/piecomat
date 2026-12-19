import { dodajDni, dzienWarszawa, poczatekDniaWarszawa } from "@/lib/czas";

export interface ZapytanieDoRaportu {
  wojewodztwo: string | null;
  powiat?: string | null;
  kategoria: string | null;
  zrodlo: unknown;
  status: string;
}

const PRZYJETE = ["PRZYJETE", "KONTAKT", "OGLEDZINY", "OFERTA", "MONTAZ", "MONTAZ_ZAKONCZONY", "WYGRANA", "PRZEGRANA"];
const MONTAZ = ["MONTAZ", "MONTAZ_ZAKONCZONY", "WYGRANA"];

/** Źródło ruchu z UTM: „google / cpc”, „facebook”, albo „bezpośrednie / nieznane”. */
export function zrodloRuchu(z: unknown): string {
  const o = (z ?? {}) as Record<string, unknown>;
  const s = typeof o.utm_source === "string" ? o.utm_source.trim() : "";
  const m = typeof o.utm_medium === "string" ? o.utm_medium.trim() : "";
  if (s) return m ? `${s} / ${m}` : s;
  if (typeof o.gclid === "string" && o.gclid) return "google / cpc (gclid)";
  return "bezpośrednie / nieznane";
}

function policz<T>(lista: T[], klucz: (x: T) => string): { nazwa: string; liczba: number }[] {
  const m = new Map<string, number>();
  for (const x of lista) m.set(klucz(x), (m.get(klucz(x)) ?? 0) + 1);
  return [...m].map(([nazwa, liczba]) => ({ nazwa, liczba })).sort((a, b) => b.liczba - a.liczba || a.nazwa.localeCompare(b.nazwa, "pl"));
}

/** Liczby dla raportu 15h z zapisanych zapytań (bez wizyt na stronie: te dojdą z analityki). */
export function raportZapytan(lista: ZapytanieDoRaportu[]) {
  const wazne = lista.filter((z) => z.status !== "OCZEKUJE_NA_SMS"); // niepotwierdzone kodem SMS nie są jeszcze zapytaniami
  return {
    razem: wazne.length,
    niepotwierdzoneSms: lista.length - wazne.length,
    lejek: [
      { etap: "Zapytanie", liczba: wazne.length },
      { etap: "Przyjęte przez instalatora", liczba: wazne.filter((z) => PRZYJETE.includes(z.status)).length },
      { etap: "Montaż / wygrana", liczba: wazne.filter((z) => MONTAZ.includes(z.status)).length },
    ],
    wojewodztwa: policz(wazne, (z) => z.wojewodztwo ?? "nieustalone"),
    powiaty: policz(wazne, (z) => (z.powiat ? `${z.powiat}${z.wojewodztwo ? ` (${z.wojewodztwo})` : ""}` : "nieustalony")),
    kategorie: policz(wazne, (z) => z.kategoria ?? "bez kategorii"),
    zrodla: policz(wazne, (z) => zrodloRuchu(z.zrodlo)),
  };
}

/** Zakres dat z parametrów (RRRR-MM-DD), domyślnie ostatnie 30 dni; „do” włącznie. Granice dni w czasie polskim. */
export function zakresDat(od: string | undefined, do_: string | undefined, teraz = new Date()) {
  const ok = (s?: string) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) ? s : null);
  const dzis = dzienWarszawa(teraz);
  const doS = ok(do_) ?? dzis;
  const odS = ok(od) ?? dodajDni(doS, -29);
  const [a, b] = odS <= doS ? [odS, doS] : [doS, odS];
  return { odS: a, doS: b, od: poczatekDniaWarszawa(a), doWyl: poczatekDniaWarszawa(dodajDni(b, 1)) };
}

/** Zestawienia do eksportu CSV (15h). Każde: nagłówki + wiersze, bez danych osobowych. */
export const RODZAJE_ZESTAWIEN = ["wojewodztwa", "powiaty", "kategorie", "zrodla", "lejek"] as const;
export type RodzajZestawienia = (typeof RODZAJE_ZESTAWIEN)[number];

export function zestawienie(rodzaj: RodzajZestawienia, r: ReturnType<typeof raportZapytan>, lejekSciezki: { nazwa: string; liczba: number; procentPoprzedniego: number | null }[]): { naglowki: string[]; wiersze: unknown[][] } {
  if (rodzaj === "lejek") return { naglowki: ["etap", "liczba", "procent_poprzedniego"], wiersze: lejekSciezki.map((e) => [e.nazwa, e.liczba, e.procentPoprzedniego ?? ""]) };
  const lista = rodzaj === "wojewodztwa" ? r.wojewodztwa : rodzaj === "powiaty" ? r.powiaty : rodzaj === "kategorie" ? r.kategorie : r.zrodla;
  const nazwa = { wojewodztwa: "wojewodztwo", powiaty: "powiat", kategorie: "kategoria", zrodla: "zrodlo" }[rodzaj];
  return { naglowki: [nazwa, "zapytania", "udzial_proc"], wiersze: lista.map((x) => [x.nazwa, x.liczba, r.razem ? Math.round((x.liczba / r.razem) * 1000) / 10 : 0]) };
}
