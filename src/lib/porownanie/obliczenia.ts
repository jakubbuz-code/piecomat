/**
 * Porównanie źródeł ciepła dla domu klienta (sekcja 8a) – czyste obliczenia.
 * Koszt roczny = energia cieplna C.O. × cena energii ÷ sprawność. Brak którejkolwiek wartości = null („do weryfikacji”).
 * Koszt łączny = zakup z montażem + koszt roczny × lata (stałe ceny; bez inflacji, serwisu i dotacji).
 */
import { grupa, nosnikiPorownania, type NosnikPorownania } from "@/lib/silnik/wspolczynniki";

export type KluczTechnologii = "pompa" | "pellet" | "drewno" | "gaz";

export interface WejscieTechnologii { klucz: KluczTechnologii; nosnik: NosnikPorownania; zakup: number | null; sprawnosc: number | null }

export interface WynikTechnologii {
  klucz: KluczTechnologii;
  rocznyKoszt: number | null;
  kosztLaczny: number | null;
  /** Lata zwrotu względem obecnego ogrzewania; null z powodem w `zwrotOpis`. */
  okresZwrotuLat: number | null;
  zwrotOpis: string;
}

export interface WynikPorownania {
  technologie: WynikTechnologii[];
  wykres: Record<string, number | null>[];
  obecnyRoczny: number | null;
}

export function obliczPorownanie(a: {
  technologie: WejscieTechnologii[];
  energiaCieplaKWh: number | null;
  ceny: Record<NosnikPorownania, number | null>;
  /** Horyzont w latach; null = do weryfikacji (brak kosztu łącznego i wykresu). */
  horyzont: number | null;
  /** Obecne ogrzewanie: zużycie × wartość opałowa [kWh/rok energii paliwa] i jego nośnik; null = nieznane. */
  obecne: { energiaPaliwaKWh: number | null; nosnik: NosnikPorownania | null };
}): WynikPorownania {
  const cenaObecna = a.obecne.nosnik ? a.ceny[a.obecne.nosnik] : null;
  const obecnyRoczny = a.obecne.energiaPaliwaKWh != null && cenaObecna != null ? a.obecne.energiaPaliwaKWh * cenaObecna : null;
  const technologie = a.technologie.map((t): WynikTechnologii => {
    const cena = a.ceny[t.nosnik];
    const rocznyKoszt = a.energiaCieplaKWh != null && cena != null && t.sprawnosc ? (a.energiaCieplaKWh * cena) / t.sprawnosc : null;
    const kosztLaczny = rocznyKoszt != null && t.zakup != null && a.horyzont != null ? t.zakup + rocznyKoszt * a.horyzont : null;
    let okresZwrotuLat: number | null = null;
    let zwrotOpis: string;
    if (obecnyRoczny == null) zwrotOpis = "podaj paliwo i roczne zużycie obecnego ogrzewania";
    else if (t.zakup == null || rocznyKoszt == null) zwrotOpis = "do wyliczenia (brak ceny zakupu lub kosztu rocznego)";
    else if (obecnyRoczny - rocznyKoszt <= 0) zwrotOpis = "brak oszczędności względem obecnego ogrzewania";
    else { okresZwrotuLat = t.zakup / (obecnyRoczny - rocznyKoszt); zwrotOpis = `${okresZwrotuLat.toLocaleString("pl-PL", { maximumFractionDigits: 1 })} lat`; }
    return { klucz: t.klucz, rocznyKoszt, kosztLaczny, okresZwrotuLat, zwrotOpis };
  });
  // Na wykresie tylko technologie z pełnymi danymi (zakup + koszt roczny) – bez linii startujących od zera.
  const wykres = a.horyzont == null ? [] : Array.from({ length: a.horyzont + 1 }, (_, rok) => {
    const w: Record<string, number | null> = { rok };
    for (const t of technologie) {
      const zakup = a.technologie.find((x) => x.klucz === t.klucz)!.zakup;
      w[t.klucz] = t.rocznyKoszt == null || zakup == null ? null : Math.round(zakup + t.rocznyKoszt * rok);
    }
    return w;
  });
  return { technologie, wykres, obecnyRoczny };
}

/** Horyzont z parametru klienta (1–30) albo z panelu; brak obu = null. */
export function horyzontZ(parametr: number | null, zPanelu: number | null): number | null {
  const h = parametr ?? zPanelu;
  return h == null ? null : Math.min(30, Math.max(1, Math.round(h)));
}

const JEDNOSTKI_ULAMKA = ["", "-", "–", "ułamek"];

/**
 * Sprawność / SCOP z karty urządzenia z uwzględnieniem jednostki atrybutu (definicja atrybutu kategorii).
 * - sprawność w „%” → ułamek (92 % → 0,92); wartość ≤ 1 opisana jako „%” jest niejednoznaczna,
 * - sprawność jako ułamek (jednostka „-”/pusta) → bez zmian; wartość > 2 opisana jako ułamek – niejednoznaczna,
 * - sprawność bez jednostki w definicji – niejednoznaczna (nie zgadujemy, czy to % czy ułamek),
 * - SCOP: liczba bezwymiarowa; jednostka „%” – niejednoznaczna.
 * Niejednoznaczna / brak = null („brak danych”).
 */
export function sprawnoscZAtrybutu(wartosc: unknown, jednostka: string | null | undefined, rodzaj: "sprawnosc" | "scop"): number | null {
  if (typeof wartosc !== "number" || !Number.isFinite(wartosc) || wartosc <= 0) return null;
  const j = jednostka?.trim().toLowerCase();
  if (rodzaj === "scop") return j == null || JEDNOSTKI_ULAMKA.includes(j) ? wartosc : null;
  if (j === "%") return wartosc > 1 ? wartosc / 100 : null;
  if (j != null && JEDNOSTKI_ULAMKA.includes(j)) return wartosc <= 2 ? wartosc : null;
  return null;
}

/** Zakres ceny energii z definicji pola w panelu (/panel/wspolczynniki, grupa porownanie.ceny_energii). */
export function zakresCeny(n: NosnikPorownania): { min: number | null; max: number | null } {
  const p = grupa("porownanie.ceny_energii")?.pola.find((x) => x.pole === n);
  return { min: p?.min ?? null, max: p?.max ?? null };
}

/**
 * Cena energii wpisana przez klienta (parametr cena_<nośnik>, przecinek dziesiętny): ten sam zakres co w panelu.
 * Puste = null (cena z panelu); poza zakresem albo nie-liczba = błąd (nie zgadujemy, co klient miał na myśli).
 */
export function cenyKlienta(pobierz: (k: string) => string): { ceny: Record<NosnikPorownania, number | null>; bledy: string[] } {
  const bledy: string[] = [];
  const ceny = Object.fromEntries(nosnikiPorownania.map((n) => {
    const t = pobierz(`cena_${n}`).trim();
    if (!t) return [n, null];
    const v = Number(t.replace(",", "."));
    const { min, max } = zakresCeny(n);
    if (!Number.isFinite(v) || (min != null && v < min) || (max != null && v > max)) {
      bledy.push(`Cena ${n} poza zakresem ${min ?? "–"}–${max ?? "–"} zł/kWh.`);
      return [n, null];
    }
    return [n, v];
  })) as Record<NosnikPorownania, number | null>;
  return { ceny, bledy };
}
