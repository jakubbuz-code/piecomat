import { createHash } from "node:crypto";

/**
 * Logika okresowych zadań kontrolnych (sekcja 16): linki do dokumentów producentów, wiekowe ceny, lista ZUM.
 * Bez dostępu do bazy i sieci – adaptery (HTTP, źródło ZUM) wstrzykiwane, żeby testy działały na atrapach.
 * Wynik kontroli to „problem” – trafia na listę „Do weryfikacji” (UwagaKontrolna); danych produktu nie zmieniamy.
 */

export type Rodzaj = "LINK_DOKUMENTU" | "WIEK_CENY" | "LISTA_ZUM";

export interface Problem {
  rodzaj: Rodzaj;
  obiekt: "Link" | "Cena" | "Produkt";
  obiektId: string;
  produktId: string | null;
  opis: string;
  odcisk: string;
  szczegoly?: Record<string, unknown>;
}

const DZIEN_MS = 86_400_000;

// ───────── Linki ─────────

export interface WynikHttp { status: number | null; blad: "limit_czasu" | "dns" | "polaczenie" | "adres" | "inny" | null; opisBledu?: string }

/** Adapter HTTP (prawdziwy w http.ts, w testach atrapa). */
export interface KlientHttp {
  zadanie(metoda: "HEAD" | "GET", url: string, limitMs: number): Promise<WynikHttp>;
}

export interface WynikLinku { ok: boolean; kodHttp: number | null; blad: string | null; trwaly: boolean }

/** HEAD, a gdy serwer go nie obsługuje (405/501/403/400) albo zerwie połączenie – GET. */
export async function sprawdzLink(url: string, klient: KlientHttp, limitMs: number): Promise<WynikLinku> {
  let w = await klient.zadanie("HEAD", url, limitMs);
  if (w.blad === "adres") return { ok: false, kodHttp: null, blad: w.opisBledu ?? "niedozwolony adres", trwaly: true };
  if ((w.status != null && [400, 403, 405, 501].includes(w.status)) || w.blad === "polaczenie" || w.blad === "inny") {
    w = await klient.zadanie("GET", url, limitMs);
  }
  return ocenOdpowiedz(w);
}

export function ocenOdpowiedz(w: WynikHttp): WynikLinku {
  if (w.blad) {
    const opis = { limit_czasu: "przekroczony czas odpowiedzi", dns: "nie znaleziono serwera", polaczenie: "błąd połączenia", adres: "niedozwolony adres", inny: "błąd połączenia" }[w.blad];
    return { ok: false, kodHttp: null, blad: opis, trwaly: w.blad === "adres" };
  }
  const s = w.status ?? 0;
  if (s >= 200 && s < 400) return { ok: true, kodHttp: s, blad: null, trwaly: false };
  // 404/410 – dokument usunięty lub przeniesiony: od razu do weryfikacji. Pozostałe (5xx, 429…) – po kolejnym nieudanym sprawdzeniu.
  return { ok: false, kodHttp: s, blad: s === 404 || s === 410 ? "dokument nie istnieje (HTTP " + s + ")" : `odpowiedź HTTP ${s}`, trwaly: s === 404 || s === 410 };
}

export interface UzycieLinku { url: string; obiekt: "Dokument" | "Produkt" | "WymaganieKominowe"; obiektId: string; produktId: string; nazwa: string }
export interface PoprzednieSprawdzenie { url: string; sprawdzono: Date; ok: boolean; bledyZRzedu: number }

export const poprawnyLink = (url: string) => {
  try { const u = new URL(url); return u.protocol === "https:" || u.protocol === "http:"; } catch { return false; }
};

/** Adresy do sprawdzenia w tym przebiegu: nigdy niesprawdzane najpierw, potem najdawniej sprawdzane; tylko starsze niż interwał. */
export function wybierzLinki(uzycia: UzycieLinku[], poprzednie: PoprzednieSprawdzenie[], teraz: Date, coIleDni: number, maks: number): string[] {
  const kiedy = new Map(poprzednie.map((p) => [p.url, p.sprawdzono.getTime()]));
  const granica = teraz.getTime() - coIleDni * DZIEN_MS;
  const adresy = [...new Set(uzycia.map((u) => u.url.trim()).filter(poprawnyLink))];
  return adresy
    .filter((u) => (kiedy.get(u) ?? -Infinity) <= granica)
    .sort((a, b) => (kiedy.get(a) ?? -Infinity) - (kiedy.get(b) ?? -Infinity) || a.localeCompare(b))
    .slice(0, maks);
}

/** Identyfikator uwagi dla adresu (adres może być długi – w indeksie skrót). */
export const idLinku = (url: string) => createHash("sha256").update(url).digest("hex").slice(0, 32);

/** Problem dla adresu: błąd trwały (404/410) od razu, przejściowy – dopiero przy drugim z rzędu. */
export function problemLinku(url: string, wynik: WynikLinku, bledyZRzedu: number, uzycia: UzycieLinku[]): Problem | null {
  if (wynik.ok) return null;
  if (!wynik.trwaly && bledyZRzedu < 2) return null;
  const gdzie = uzycia.filter((u) => u.url.trim() === url);
  return {
    rodzaj: "LINK_DOKUMENTU",
    obiekt: "Link",
    obiektId: idLinku(url),
    produktId: gdzie[0]?.produktId ?? null,
    opis: `Link do dokumentu producenta nie działa: ${wynik.blad}`,
    odcisk: wynik.kodHttp != null ? `http:${wynik.kodHttp}` : `blad:${wynik.blad}`,
    szczegoly: { url, kodHttp: wynik.kodHttp, blad: wynik.blad, gdzie: gdzie.slice(0, 20).map((g) => ({ obiekt: g.obiekt, obiektId: g.obiektId, produktId: g.produktId, nazwa: g.nazwa })) },
  };
}

/** Wykonuje zadania z ograniczoną równoległością (żeby nie zalać serwerów producentów). */
export async function poKolei<T, W>(elementy: T[], rownolegle: number, f: (e: T) => Promise<W>): Promise<W[]> {
  const wyniki: W[] = new Array(elementy.length);
  let i = 0;
  const watki = Array.from({ length: Math.max(1, Math.min(rownolegle, elementy.length)) }, async () => {
    while (i < elementy.length) { const n = i++; wyniki[n] = await f(elementy[n]); }
  });
  await Promise.all(watki);
  return wyniki;
}

// ───────── Wiekowe ceny ─────────

export interface NajnowszaCena { cenaId: string; produktId: string; produkt: string; obowiazujeOd: Date; zrodlo: string }

/** Najnowsza cena produktu starsza niż maksWiekDni → do weryfikacji. maksWiekDni = null → kontrola wyłączona. */
export function cenyWiekowe(ceny: NajnowszaCena[], teraz: Date, maksWiekDni: number | null): Problem[] {
  if (maksWiekDni == null) return [];
  const granica = teraz.getTime() - maksWiekDni * DZIEN_MS;
  return ceny
    .filter((c) => c.obowiazujeOd.getTime() < granica)
    .map((c) => {
      const dni = Math.floor((teraz.getTime() - c.obowiazujeOd.getTime()) / DZIEN_MS);
      return {
        rodzaj: "WIEK_CENY" as const,
        obiekt: "Produkt" as const,
        obiektId: c.produktId,
        produktId: c.produktId,
        opis: `Cena nieaktualizowana od ${dni} dni (próg: ${maksWiekDni} dni) – sprawdź cennik.`,
        odcisk: c.cenaId,
        szczegoly: { cenaId: c.cenaId, obowiazujeOd: c.obowiazujeOd.toISOString(), zrodlo: c.zrodlo, produkt: c.produkt },
      };
    });
}

// ───────── Lista ZUM ─────────

/** Wpis ze źródła listy ZUM (Lista Zielonych Urządzeń i Materiałów). Źródło wskaże właściciel – do tego czasu adapter-atrapa. */
export interface WpisZum { producent: string; model: string; identyfikator?: string | null }

export interface ZrodloZum {
  nazwa: string;
  /** null = źródło niedostępne / niewskazane (kontrola pominięta, nic nie zmieniamy). */
  pobierz(): Promise<WpisZum[] | null>;
}

export const normalizujNazwe = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ł/g, "l").replace(/Ł/g, "l").toLowerCase().replace(/[^a-z0-9]+/g, "");

export interface ProduktZum { id: string; producent: string; model: string; listaZum: "TAK" | "NIE" | "NIEZNANE" }

/**
 * Rozbieżności między kartą produktu a listą ZUM. Nie ustawiamy statusu sami – nadzór sprawdza i zapisuje z datą sprawdzenia.
 * Produkt „nieznane” i nieobecny na liście: brak informacji, nie zgłaszamy (lista może być niepełna lub nazwa inna).
 */
export function porownajZum(produkty: ProduktZum[], wpisy: WpisZum[]): Problem[] {
  const naLiscie = new Set(wpisy.map((w) => `${normalizujNazwe(w.producent)}|${normalizujNazwe(w.model)}`));
  const wynik: Problem[] = [];
  for (const p of produkty) {
    const jest = naLiscie.has(`${normalizujNazwe(p.producent)}|${normalizujNazwe(p.model)}`);
    const nazwa = `${p.producent} ${p.model}`;
    if (jest && p.listaZum !== "TAK") {
      wynik.push({ rodzaj: "LISTA_ZUM", obiekt: "Produkt", obiektId: p.id, produktId: p.id, opis: `Lista ZUM: urządzenie znalezione na liście, w karcie „${p.listaZum === "NIE" ? "nie" : "nieznane"}”.`, odcisk: `jest:${p.listaZum}`, szczegoly: { produkt: nazwa, naLiscie: true, wKarcie: p.listaZum } });
    } else if (!jest && p.listaZum === "TAK") {
      wynik.push({ rodzaj: "LISTA_ZUM", obiekt: "Produkt", obiektId: p.id, produktId: p.id, opis: "Lista ZUM: urządzenia nie znaleziono na liście, w karcie „tak”.", odcisk: "brak:TAK", szczegoly: { produkt: nazwa, naLiscie: false, wKarcie: p.listaZum } });
    }
  }
  return wynik;
}

// ───────── Uzgodnienie z listą „do weryfikacji” ─────────

export interface IstniejacaUwaga { id: string; rodzaj: Rodzaj; obiektId: string; odcisk: string; status: "OTWARTA" | "ROZPATRZONA" }

export type Operacja =
  | { typ: "utworz"; problem: Problem }
  | { typ: "odswiez"; id: string; problem: Problem } // nadal otwarta – aktualizacja opisu i daty wykrycia
  | { typ: "otworz_ponownie"; id: string; problem: Problem } // rozpatrzona, ale stan się zmienił
  | { typ: "zamknij"; id: string } // problem ustąpił (sprawdzony obiekt jest w porządku)
  | { typ: "wyczysc_odcisk"; id: string }; // rozpatrzona, obiekt w porządku – ten sam problem w przyszłości otworzy ją ponownie

/**
 * Porównuje wykryte problemy z istniejącymi uwagami.
 * sprawdzone = obiektId, które w tym przebiegu sprawdzono (tylko dla nich zamykamy uwagi, gdy problem ustąpił).
 */
export function uzgodnijUwagi(rodzaj: Rodzaj, istniejace: IstniejacaUwaga[], wykryte: Problem[], sprawdzone: Set<string>): Operacja[] {
  const ops: Operacja[] = [];
  const mapa = new Map(istniejace.filter((u) => u.rodzaj === rodzaj).map((u) => [u.obiektId, u]));
  const wykryteId = new Set<string>();
  for (const p of wykryte) {
    if (p.rodzaj !== rodzaj) continue;
    wykryteId.add(p.obiektId);
    const u = mapa.get(p.obiektId);
    if (!u) ops.push({ typ: "utworz", problem: p });
    else if (u.status === "OTWARTA") ops.push({ typ: "odswiez", id: u.id, problem: p });
    else if (u.odcisk !== p.odcisk) ops.push({ typ: "otworz_ponownie", id: u.id, problem: p });
  }
  for (const u of mapa.values()) {
    if (!sprawdzone.has(u.obiektId) || wykryteId.has(u.obiektId)) continue;
    if (u.status === "OTWARTA") ops.push({ typ: "zamknij", id: u.id });
    else if (u.odcisk !== "") ops.push({ typ: "wyczysc_odcisk", id: u.id });
  }
  return ops;
}

/** Czy kontrola jest należna (ostatni przebieg starszy niż interwał). */
export function nalezna(ostatnio: string | null | undefined, coIleDni: number, teraz: Date): boolean {
  if (!ostatnio) return true;
  const t = Date.parse(ostatnio);
  return Number.isNaN(t) || teraz.getTime() - t >= coIleDni * DZIEN_MS - 60_000;
}
