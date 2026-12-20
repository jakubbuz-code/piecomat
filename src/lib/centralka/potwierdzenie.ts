/**
 * Potwierdzenie przez klienta wyniku kontaktu oznaczonego przez instalatora (rozliczenie „za umówione spotkanie”).
 * Ryzyka: „kontakt stracony” przy umówieniu się z klientem poza Piecomatem albo „spotkanie umówione” bez rozmowy.
 * Klient dostaje SMS i e-mail z linkiem jednorazowym; odpowiedź może otworzyć spór albo flagę podejrzenia obejścia.
 * Czyste funkcje – testowane bez bazy.
 */

/** Ważność linku potwierdzenia [h] – do potwierdzenia przez Kubę. */
export const WAZNOSC_POTWIERDZENIA_GODZ = 7 * 24;

export const RODZAJE_POTWIERDZENIA = ["spotkanie", "stracony"] as const;
export type RodzajPotwierdzenia = (typeof RODZAJE_POTWIERDZENIA)[number];

export const ODPOWIEDZI: Record<RodzajPotwierdzenia, Record<string, string>> = {
  spotkanie: {
    tak_termin: "Tak, potwierdzam termin",
    inny_termin: "Nie, umawialiśmy się inaczej",
    nikt_nie_dzwonil: "Nikt do mnie nie dzwonił",
  },
  stracony: {
    umowilismy_sie: "Tak, umówiliśmy się",
    rozmawialismy: "Tak, rozmawialiśmy, bez umówienia",
    brak_kontaktu: "Nie, nikt się ze mną nie kontaktował",
  },
};

export const ETYKIETY_ODPOWIEDZI: Record<string, string> = Object.assign({}, ...Object.values(ODPOWIEDZI));

export function poprawnaOdpowiedz(rodzaj: string, odp: string): rodzaj is RodzajPotwierdzenia {
  return (RODZAJE_POTWIERDZENIA as readonly string[]).includes(rodzaj) && Object.hasOwn(ODPOWIEDZI[rodzaj as RodzajPotwierdzenia], odp);
}

export interface SkutekOdpowiedzi {
  /** Klient zaprzecza umówionemu spotkaniu – spór do rozpatrzenia przez nadzór. */
  spor: boolean;
  /** Klient twierdzi, że się umówił, a firma oznaczyła „kontakt stracony” – możliwe obejście Piecomatu. */
  podejrzenieObejscia: boolean;
  /** Wstrzymanie opłaty za spotkanie do rozpatrzenia sporu (tylko gdy opłata jest naliczana przy spotkaniu). */
  wstrzymajOplate: boolean;
  /** Czy zgłosić do panelu nadzoru. */
  doNadzoru: boolean;
}

export function skutekOdpowiedzi(rodzaj: RodzajPotwierdzenia, odp: string, oplataNaliczana: boolean): SkutekOdpowiedzi {
  if (rodzaj === "spotkanie") {
    const spor = odp === "inny_termin" || odp === "nikt_nie_dzwonil";
    return { spor, podejrzenieObejscia: false, wstrzymajOplate: spor && oplataNaliczana, doNadzoru: spor };
  }
  const podejrzenieObejscia = odp === "umowilismy_sie";
  return { spor: false, podejrzenieObejscia, wstrzymajOplate: false, doNadzoru: podejrzenieObejscia };
}

export const wygasaPotwierdzenie = (wyslano: Date) => new Date(wyslano.getTime() + WAZNOSC_POTWIERDZENIA_GODZ * 3_600_000);

export type StanPotwierdzenia = "aktywne" | "wygaslo" | "odpowiedziano";
export function stanPotwierdzenia(p: { wygasa: Date; odpowiedziano: Date | null }, teraz: Date): StanPotwierdzenia {
  if (p.odpowiedziano) return "odpowiedziano";
  return p.wygasa.getTime() <= teraz.getTime() ? "wygaslo" : "aktywne";
}

/** Format tokenu w linku (base64url, 32 bajty). */
export const poprawnyToken = (t: string) => /^[A-Za-z0-9_-]{40,64}$/.test(t);

const nazwa = (f: string) => f.replace(/[\r\n]+/g, " ").slice(0, 60);

export function trescSmsPotwierdzenia(rodzaj: RodzajPotwierdzenia, firma: string, link: string): string {
  return rodzaj === "spotkanie"
    ? `Piecomat: firma ${nazwa(firma)} zgłosiła umówienie oględzin. Potwierdź termin: ${link}`
    : `Piecomat: czy firma ${nazwa(firma)} kontaktowała się z Tobą? Odpowiedz: ${link}`;
}

export function trescEmailaPotwierdzenia(d: { rodzaj: RodzajPotwierdzenia; numer: string; imie: string; firma: string; termin: string | null; link: string }): { szablon: string; temat: string; tekst: string } {
  const imie = d.imie.replace(/[\r\n]+/g, " ").slice(0, 60);
  const stopka = "\n\nLink jest jednorazowy i ważny " + WAZNOSC_POTWIERDZENIA_GODZ / 24 + " dni. Nie przekazuj go innym.\nZespół Piecomat";
  if (d.rodzaj === "spotkanie") {
    return {
      szablon: "potwierdzenie_spotkania",
      temat: `Potwierdź termin oględzin – zapytanie ${d.numer}`,
      tekst: `Dzień dobry ${imie},\n\nfirma ${nazwa(d.firma)} zgłosiła, że umówiła z Tobą oględziny${d.termin ? ` na ${d.termin}` : ""} (zapytanie ${d.numer}).\nPotwierdź termin oględzin jednym kliknięciem:\n${d.link}${stopka}`,
    };
  }
  return {
    szablon: "potwierdzenie_kontaktu",
    temat: `Czy firma ${nazwa(d.firma)} kontaktowała się z Tobą? – zapytanie ${d.numer}`,
    tekst: `Dzień dobry ${imie},\n\nfirma ${nazwa(d.firma)} zgłosiła, że nie udało się umówić spotkania w sprawie zapytania ${d.numer}.\nCzy firma kontaktowała się z Tobą? Odpowiedz jednym kliknięciem:\n${d.link}${stopka}`,
  };
}

// ───────── Wskaźniki ─────────

export interface PotwierdzenieDoWskaznikow { instalatorId: string; rodzaj: string; odpowiedz: string | null; spor: boolean; podejrzenieObejscia: boolean }
export interface WskaznikiPotwierdzen {
  /** Spotkania potwierdzone przez klienta / spotkania z odpowiedzią klienta. */
  spotkaniaPotwierdzone: number;
  spotkaniaZOdpowiedzia: number;
  odsetekPotwierdzonychSpotkan: number | null;
  spory: number;
  podejrzeniaObejscia: number;
}

export function wskaznikiPotwierdzen(lista: PotwierdzenieDoWskaznikow[], instalatorId: string): WskaznikiPotwierdzen {
  const l = lista.filter((p) => p.instalatorId === instalatorId);
  const sp = l.filter((p) => p.rodzaj === "spotkanie" && p.odpowiedz);
  const tak = sp.filter((p) => p.odpowiedz === "tak_termin").length;
  return {
    spotkaniaPotwierdzone: tak,
    spotkaniaZOdpowiedzia: sp.length,
    odsetekPotwierdzonychSpotkan: sp.length ? Math.round((tak / sp.length) * 100) : null,
    spory: l.filter((p) => p.spor).length,
    podejrzeniaObejscia: l.filter((p) => p.podejrzenieObejscia).length,
  };
}
