import type { UstawieniaSystemu } from "./ustawienia";

/**
 * Monitoring: ocena stanu serwisu i plan alertów (bez wysyłki – ta w serwer.ts przez adapter e-mail i webhook).
 * Kopie zapasowe i test odtworzenia robią skrypty poza aplikacją; zostawiają pliki stanu JSON w deploy/kopie/stan,
 * montowane do kontenera aplikacji tylko do odczytu (KATALOG_STANU_KOPII).
 */

export interface StanKopii { kiedy: string; plikBazy: string | null; rozmiarBazy: number | null; plikPlikow: string | null; rozmiarPlikow: number | null }
export interface StanTestuOdtworzenia { kiedy: string; wynik: "ok" | "blad"; plik: string | null; tabele: number | null; wiersze: number | null; komunikat: string | null }

const tekst = (v: unknown) => (typeof v === "string" ? v.slice(0, 300) : null);
const liczba = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const data = (v: unknown) => (typeof v === "string" && !Number.isNaN(Date.parse(v)) ? v : null);

export function czytajStanKopii(json: unknown): StanKopii | null {
  if (!json || typeof json !== "object") return null;
  const o = json as Record<string, unknown>;
  const kiedy = data(o.kiedy);
  return kiedy ? { kiedy, plikBazy: tekst(o.plikBazy), rozmiarBazy: liczba(o.rozmiarBazy), plikPlikow: tekst(o.plikPlikow), rozmiarPlikow: liczba(o.rozmiarPlikow) } : null;
}

export function czytajStanTestu(json: unknown): StanTestuOdtworzenia | null {
  if (!json || typeof json !== "object") return null;
  const o = json as Record<string, unknown>;
  const kiedy = data(o.kiedy);
  if (!kiedy || (o.wynik !== "ok" && o.wynik !== "blad")) return null;
  return { kiedy, wynik: o.wynik, plik: tekst(o.plik), tabele: liczba(o.tabele), wiersze: liczba(o.wiersze), komunikat: tekst(o.komunikat) };
}

export interface StanSystemu {
  baza: boolean;
  kolejka: { zalegle: number; najstarszaMin: number | null } | null;
  /** undefined = katalog stanu kopii nieskonfigurowany (np. lokalnie) – nie oceniamy kopii. */
  kopia?: StanKopii | null;
  test?: StanTestuOdtworzenia | null;
  bledyOstatniaGodzina: number | null;
}

export interface Alarm { klucz: string; opis: string }

const GODZ = 3_600_000;

export function ocenStanSystemu(s: StanSystemu, u: UstawieniaSystemu, teraz: Date): Alarm[] {
  const a: Alarm[] = [];
  if (!s.baza) a.push({ klucz: "baza", opis: "Baza danych nie odpowiada." });
  if (s.kolejka && s.kolejka.najstarszaMin != null && s.kolejka.najstarszaMin > u.kolejkaMaksWiekMin) {
    a.push({ klucz: "kolejka", opis: `Kolejka wysyłek: ${s.kolejka.zalegle} zaległych, najstarsza czeka ${s.kolejka.najstarszaMin} min (próg ${u.kolejkaMaksWiekMin} min).` });
  }
  if (s.kopia !== undefined) {
    if (!s.kopia) a.push({ klucz: "kopia", opis: "Brak informacji o kopii zapasowej bazy (kontener „kopie” nie zapisał stanu)." });
    else {
      const wiek = Math.floor((teraz.getTime() - Date.parse(s.kopia.kiedy)) / GODZ);
      if (wiek > u.kopiaMaksWiekGodz) a.push({ klucz: "kopia", opis: `Ostatnia kopia bazy sprzed ${wiek} h (próg ${u.kopiaMaksWiekGodz} h).` });
    }
  }
  if (s.test !== undefined) {
    if (!s.test) a.push({ klucz: "test_odtworzenia", opis: "Test odtworzenia kopii nie był jeszcze uruchomiony (deploy/test-odtworzenia.sh)." });
    else if (s.test.wynik === "blad") a.push({ klucz: "test_odtworzenia", opis: `Ostatni test odtworzenia kopii nieudany: ${s.test.komunikat ?? "bez opisu"}.` });
    else {
      const dni = Math.floor((teraz.getTime() - Date.parse(s.test.kiedy)) / (24 * GODZ));
      if (dni > u.testOdtworzeniaMaksWiekDni) a.push({ klucz: "test_odtworzenia", opis: `Ostatni udany test odtworzenia sprzed ${dni} dni (próg ${u.testOdtworzeniaMaksWiekDni} dni).` });
    }
  }
  if (s.bledyOstatniaGodzina) a.push({ klucz: "bledy", opis: `Błędy serwera w ostatniej godzinie: ${s.bledyOstatniaGodzina} (szczegóły: /panel/system).` });
  return a;
}

/** Ogólny stan do /api/zdrowie: awaria (503) tylko, gdy nie działa baza. */
export function stanOgolny(s: Pick<StanSystemu, "baza" | "kolejka">, kolejkaMaksWiekMin: number): "ok" | "uwaga" | "awaria" {
  if (!s.baza) return "awaria";
  if (s.kolejka?.najstarszaMin != null && s.kolejka.najstarszaMin > kolejkaMaksWiekMin) return "uwaga";
  return "ok";
}

export type StanAlertow = Record<string, { od: string; wyslano: string; opis: string }>;

export interface PlanAlertow { wyslij: Alarm[]; przywrocone: Alarm[]; nowyStan: StanAlertow }

/** Nowy alarm – od razu; trwający – ponownie po ponowienieGodz; ustąpiony – jedna wiadomość „przywrócono”. */
export function planAlertow(aktywne: Alarm[], stan: StanAlertow, teraz: Date, ponowienieGodz: number): PlanAlertow {
  const nowyStan: StanAlertow = {};
  const wyslij: Alarm[] = [];
  for (const a of aktywne) {
    const byl = stan[a.klucz];
    if (!byl || teraz.getTime() - Date.parse(byl.wyslano) >= ponowienieGodz * GODZ) {
      wyslij.push(a);
      nowyStan[a.klucz] = { od: byl?.od ?? teraz.toISOString(), wyslano: teraz.toISOString(), opis: a.opis };
    } else nowyStan[a.klucz] = { ...byl, opis: a.opis };
  }
  const przywrocone = Object.entries(stan).filter(([k]) => !aktywne.some((a) => a.klucz === k)).map(([klucz, v]) => ({ klucz, opis: v.opis }));
  return { wyslij, przywrocone, nowyStan };
}

export function trescAlertu(p: Pick<PlanAlertow, "wyslij" | "przywrocone">, srodowisko: string): { temat: string; tekst: string } | null {
  if (p.wyslij.length === 0 && p.przywrocone.length === 0) return null;
  const linie: string[] = [];
  if (p.wyslij.length) linie.push("Problemy:", ...p.wyslij.map((a) => `- ${a.opis}`));
  if (p.przywrocone.length) linie.push(...(linie.length ? [""] : []), "Ustąpiło:", ...p.przywrocone.map((a) => `- ${a.opis}`));
  const temat = p.wyslij.length ? `[Piecomat ${srodowisko}] Alert: ${p.wyslij.map((a) => a.klucz).join(", ")}` : `[Piecomat ${srodowisko}] Przywrócono: ${p.przywrocone.map((a) => a.klucz).join(", ")}`;
  return { temat, tekst: linie.join("\n") };
}
