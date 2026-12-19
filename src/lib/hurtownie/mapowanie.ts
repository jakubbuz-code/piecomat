import { z } from "zod";
import { NIEJEDNOZNACZNA_LICZBA, niejednoznacznaLiczba, normalizujEan, normalizujKod, parsujLiczbe, poprawnyEan, type Dziesietny, type Rekord } from "./csv";

/** Pola Piecomatu, na które mapujemy kolumny pliku hurtowni. */
export const POLA_MAPOWANIA = [
  { klucz: "ean", etykieta: "EAN (GTIN)", wymagane: false },
  { klucz: "kodProducenta", etykieta: "Kod producenta", wymagane: false },
  { klucz: "nazwa", etykieta: "Nazwa", wymagane: false },
  { klucz: "cenaZakupuNetto", etykieta: "Cena zakupu netto", wymagane: true },
  { klucz: "dostepnosc", etykieta: "Dostępność", wymagane: false },
  { klucz: "jednostka", etykieta: "Jednostka", wymagane: false },
] as const;
export type PoleMapowania = (typeof POLA_MAPOWANIA)[number]["klucz"];
export type ProfilKolumn = Partial<Record<PoleMapowania, string>>;

const kolumna = z.string().trim().max(80, "Nazwa kolumny: maks. 80 znaków.").transform((v) => v || undefined).optional();

/** Walidacja profilu z formularza panelu. Kolumna = nazwa z nagłówka albo „#n” (numer od 1). */
export const schematProfilu = z.object({
  nazwa: z.string().trim().min(1, "Podaj nazwę profilu.").max(60, "Nazwa profilu: maks. 60 znaków."),
  kodowanie: z.enum(["auto", "utf-8", "windows-1250"], { message: "Nieznane kodowanie." }),
  separator: z.enum(["auto", ";", ",", "tab"], { message: "Nieznany separator." }),
  dziesietny: z.enum(["auto", ",", "."], { message: "Nieznany znak dziesiętny." }),
  naglowek: z.boolean(),
  pominWierszy: z.coerce.number({ message: "Liczba wierszy do pominięcia musi być liczbą." }).int("Liczba całkowita.").min(0).max(50, "Maks. 50 wierszy."),
  kolumny: z.object({ ean: kolumna, kodProducenta: kolumna, nazwa: kolumna, cenaZakupuNetto: kolumna, dostepnosc: kolumna, jednostka: kolumna }),
}).superRefine((p, ctx) => {
  if (!p.kolumny.cenaZakupuNetto) ctx.addIssue({ code: "custom", path: ["kolumny", "cenaZakupuNetto"], message: "Wskaż kolumnę z ceną zakupu netto." });
  if (!p.kolumny.ean && !p.kolumny.kodProducenta) ctx.addIssue({ code: "custom", path: ["kolumny", "ean"], message: "Wskaż kolumnę EAN albo kod producenta (potrzebne do dopasowania)." });
  for (const [k, v] of Object.entries(p.kolumny)) {
    if (v && !p.naglowek && !/^#\d{1,3}$/.test(v)) ctx.addIssue({ code: "custom", path: ["kolumny", k], message: "Bez wiersza nagłówka podaj numer kolumny, np. #2." });
  }
});
export type Profil = z.output<typeof schematProfilu>;

export interface WierszCennika {
  l: number;
  ean: string | null;
  kodProducenta: string | null;
  nazwa: string | null;
  cenaZakupuNetto: number;
  dostepnosc: string | null;
  jednostka: string | null;
  /** Klucz do dopasowań ręcznych: EAN jako GTIN-14, a bez niego znormalizowany kod producenta. */
  klucz: string;
}

export interface BladWiersza { l: number; powod: string }

export interface WynikMapowania {
  naglowki: string[];
  /** Kolumny z profilu, których nie ma w pliku – wtedy import nie ma sensu (błąd całego pliku). */
  brakKolumn: string[];
  wiersze: WierszCennika[];
  bledy: BladWiersza[];
}

/** Indeks kolumny z profilu: „#n” albo nazwa nagłówka (bez wielkości liter i spacji na brzegach). */
export function indeksKolumny(def: string, naglowki: string[]): number | null {
  const m = /^#(\d{1,3})$/.exec(def.trim());
  if (m) return Number(m[1]) - 1;
  const szukana = def.trim().toLowerCase();
  const i = naglowki.findIndex((n) => n.trim().toLowerCase() === szukana);
  return i >= 0 ? i : null;
}

const tekst = (v: string | undefined) => { const t = (v ?? "").trim(); return t ? t.slice(0, 300) : null; };

/** Rekordy CSV + profil → wiersze cennika i błędy z numerem linii i powodem. Nic nie zgaduje. */
export function zastosujProfil(rekordy: Rekord[], p: Pick<Profil, "naglowek" | "pominWierszy" | "kolumny"> & { dziesietny: Dziesietny }): WynikMapowania {
  const dane = rekordy.slice(p.pominWierszy);
  const naglowki = p.naglowek ? (dane[0]?.k ?? []).map((x) => x.trim()) : [];
  const tresc = p.naglowek ? dane.slice(1) : dane;
  const idx: Partial<Record<PoleMapowania, number>> = {};
  const brakKolumn: string[] = [];
  for (const pole of POLA_MAPOWANIA) {
    const def = p.kolumny[pole.klucz];
    if (!def) continue;
    const i = indeksKolumny(def, naglowki);
    const szerokosc = Math.max(naglowki.length, ...tresc.slice(0, 50).map((r) => r.k.length), 0);
    if (i == null || i >= szerokosc) brakKolumn.push(`${pole.etykieta}: „${def}”`);
    else idx[pole.klucz] = i;
  }
  if (brakKolumn.length) return { naglowki, brakKolumn, wiersze: [], bledy: [] };

  const wiersze: WierszCennika[] = [];
  const bledy: BladWiersza[] = [];
  const pierwszy = new Map<string, number>();
  const kom = (r: Rekord, pole: PoleMapowania) => (idx[pole] == null ? undefined : r.k[idx[pole]!]);

  for (const r of tresc) {
    if (r.k.every((x) => x.trim() === "")) continue;
    const surowaCena = (kom(r, "cenaZakupuNetto") ?? "").trim();
    const eanSurowy = tekst(kom(r, "ean"));
    const ean = eanSurowy ? normalizujEan(eanSurowy) : null;
    const kod = tekst(kom(r, "kodProducenta"));
    if (!surowaCena) { bledy.push({ l: r.l, powod: "Brak ceny zakupu netto." }); continue; }
    if (niejednoznacznaLiczba(surowaCena, p.dziesietny)) { bledy.push({ l: r.l, powod: `${NIEJEDNOZNACZNA_LICZBA} („${surowaCena.slice(0, 40)}”).` }); continue; }
    const cena = parsujLiczbe(surowaCena, p.dziesietny);
    if (cena == null) { bledy.push({ l: r.l, powod: `Nieczytelna cena zakupu netto „${surowaCena.slice(0, 40)}”.` }); continue; }
    if (cena <= 0) { bledy.push({ l: r.l, powod: "Cena zakupu netto musi być większa od zera." }); continue; }
    if (cena >= 10_000_000) { bledy.push({ l: r.l, powod: "Cena zakupu netto poza zakresem (≥ 10 mln zł) – sprawdź separator dziesiętny." }); continue; }
    if (!ean && !kod) { bledy.push({ l: r.l, powod: "Brak EAN i kodu producenta – nie da się dopasować produktu." }); continue; }
    if (ean && !poprawnyEan(ean)) { bledy.push({ l: r.l, powod: `Niepoprawny EAN „${ean.slice(0, 20)}” (długość lub cyfra kontrolna).` }); continue; }
    const klucz = ean ?? normalizujKod(kod!);
    if (!klucz) { bledy.push({ l: r.l, powod: "Pusty kod producenta po oczyszczeniu." }); continue; }
    const wczesniej = pierwszy.get(klucz);
    if (wczesniej != null) { bledy.push({ l: r.l, powod: `Powtórzony ${ean ? "EAN" : "kod producenta"} (pierwszy raz w linii ${wczesniej}).` }); continue; }
    pierwszy.set(klucz, r.l);
    wiersze.push({
      l: r.l, ean, kodProducenta: kod, nazwa: tekst(kom(r, "nazwa")), cenaZakupuNetto: cena,
      dostepnosc: tekst(kom(r, "dostepnosc")), jednostka: tekst(kom(r, "jednostka")), klucz,
    });
  }
  return { naglowki, brakKolumn, wiersze, bledy };
}
