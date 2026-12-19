"use server";

import { revalidatePath } from "next/cache";
import { wymagajRoli } from "@/lib/sesja";
import { bazaDostepna, db } from "@/lib/db";
import { wczytajModul, zapiszModul } from "@/lib/moduly/serwer";
import type { Modul } from "@/lib/moduly/ustawienia";
import { ustawInterwalProduktu, zmienSerwis } from "@/lib/przeglady/serwer";
import { moderujOpinie } from "@/lib/opinie/serwer";
import { ustawWniosek } from "@/lib/wnioski/serwer";
import { kluczWolny, kluczZNazwy } from "@/lib/wnioski/reguly";
import { naGrosze } from "@/lib/portfel/ustawienia";
import type { Wynik } from "@/lib/zapytania/przejscia";

/** Akcje nadzoru dla modułów fazy D (15b–15e). Każda zmiana: zod + LogAudytu (zapiszModul). */
export type Stan = { ok?: string; blad?: string } | undefined;

async function nadzor() {
  const s = await wymagajRoli("nadzor", "admin");
  if (!bazaDostepna()) throw new Error("Brak bazy danych.");
  return s;
}
const tekst = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
/** Pole liczbowe: puste = null (do uzupełnienia), błędne = NaN (walidacja zod odrzuci). */
const liczba = (f: FormData, k: string) => { const v = tekst(f, k).replace(",", "."); return v === "" ? null : Number(v); };
const grosze = (f: FormData, k: string) => naGrosze(tekst(f, k));
const wynik = (w: Wynik, ok: string, ...sciezki: string[]): Stan => { if (!w.ok) return { blad: w.blad }; sciezki.forEach((p) => revalidatePath(p)); return { ok }; };

/** Przełączniki modułów (sekcja 15) w jednym formularzu. */
export async function akcjaPrzelaczniki(_: Stan, f: FormData): Promise<Stan> {
  const s = await nadzor();
  for (const m of ["przeglady", "wnioski", "opinie", "finansowanie"] as Modul[]) {
    const u = await wczytajModul(m);
    const wl = f.get(`modul-${m}`) === "on";
    if (u.wlaczony === wl) continue;
    const w = await zapiszModul(m, { ...u, wlaczony: wl }, s.email);
    if (!w.ok) return { blad: w.blad };
  }
  revalidatePath("/panel/moduly");
  return { ok: "Zapisano przełączniki modułów." };
}

// ───────── 15c Przeglądy ─────────

export async function akcjaUstawieniaPrzegladow(_: Stan, f: FormData): Promise<Stan> {
  const s = await nadzor();
  const u = await wczytajModul("przeglady");
  const w = await zapiszModul("przeglady", { ...u, interwalDomyslnyMies: liczba(f, "interwal"), dniPrzed: liczba(f, "dniPrzed"), ponowienieDni: liczba(f, "ponowienie"), maksPrzypomnien: liczba(f, "maks") }, s.email);
  return wynik(w, "Zapisano ustawienia przeglądów.", "/panel/przeglady");
}

export async function akcjaInterwalProduktu(_: Stan, f: FormData): Promise<Stan> {
  const s = await nadzor();
  return wynik(await ustawInterwalProduktu(tekst(f, "slug"), { mies: tekst(f, "mies"), zrodlo: tekst(f, "zrodlo"), strona: tekst(f, "strona") }, s.email), "Zapisano interwał z DTR.", "/panel/przeglady");
}

export async function akcjaSerwisNadzor(id: string, _: Stan, f: FormData): Promise<Stan> {
  const s = await nadzor();
  return wynik(await zmienSerwis(null, id, { status: tekst(f, "status") as "NOWE", umowiono: tekst(f, "umowiono"), notatka: tekst(f, "notatka") }, s.email), "Zapisano.", "/panel/przeglady");
}

// ───────── 15d Wnioski o dotację ─────────

export async function akcjaUstawieniaWnioskow(_: Stan, f: FormData): Promise<Stan> {
  const s = await nadzor();
  const u = await wczytajModul("wnioski");
  const nazwy = tekst(f, "etapy").split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
  // Klucz istniejącego etapu zostaje przy tej samej nazwie (wnioski w toku nie tracą etapu).
  const etapy = nazwy.map((n) => ({ klucz: u.etapy.find((e) => e.nazwa === n)?.klucz ?? kluczZNazwy(n), nazwa: n }));
  if (new Set(etapy.map((e) => e.klucz)).size !== etapy.length) return { blad: "Nazwy etapów muszą być różne." };
  const w = await zapiszModul("wnioski", { ...u, etapy, dniPrzypomnienia: liczba(f, "dniPrzypomnienia") }, s.email);
  return wynik(w, "Zapisano etapy i przypomnienia.", "/panel/wnioski");
}

export async function akcjaDodajScenariusz(_: Stan, f: FormData): Promise<Stan> {
  const s = await nadzor();
  const u = await wczytajModul("wnioski");
  const nazwa = tekst(f, "nazwa");
  const klucz = kluczZNazwy(nazwa);
  if (!kluczWolny(u.scenariusze, klucz)) return { blad: "Scenariusz o takiej nazwie już istnieje." };
  return wynik(await zapiszModul("wnioski", { ...u, scenariusze: [...u.scenariusze, { klucz, nazwa, dokumenty: [] }] }, s.email), "Dodano scenariusz.", "/panel/wnioski");
}

export async function akcjaUsunScenariusz(klucz: string, _: Stan): Promise<Stan> {
  const s = await nadzor();
  const u = await wczytajModul("wnioski");
  const uzyte = await db().wniosekDotacji.count({ where: { scenariusz: klucz } });
  if (uzyte) return { blad: `Scenariusz jest używany we wnioskach (${uzyte}). Zmień scenariusz w tych wnioskach przed usunięciem.` };
  return wynik(await zapiszModul("wnioski", { ...u, scenariusze: u.scenariusze.filter((x) => x.klucz !== klucz) }, s.email), "Usunięto scenariusz.", "/panel/wnioski");
}

export async function akcjaDodajDokumentScenariusza(scenariusz: string, _: Stan, f: FormData): Promise<Stan> {
  const s = await nadzor();
  const u = await wczytajModul("wnioski");
  const sc = u.scenariusze.find((x) => x.klucz === scenariusz);
  if (!sc) return { blad: "Nie znaleziono scenariusza." };
  const nazwa = tekst(f, "nazwa");
  const klucz = kluczZNazwy(nazwa);
  if (!kluczWolny(sc.dokumenty, klucz)) return { blad: "Taki dokument już jest na liście." };
  const dok = { klucz, nazwa, opis: tekst(f, "opis"), dla: tekst(f, "dla"), zrodlo: tekst(f, "zrodlo") };
  const scenariusze = u.scenariusze.map((x) => (x.klucz === scenariusz ? { ...x, dokumenty: [...x.dokumenty, dok] } : x));
  return wynik(await zapiszModul("wnioski", { ...u, scenariusze }, s.email), "Dodano dokument do listy.", "/panel/wnioski");
}

export async function akcjaUsunDokumentScenariusza(scenariusz: string, klucz: string, _: Stan): Promise<Stan> {
  const s = await nadzor();
  const u = await wczytajModul("wnioski");
  const scenariusze = u.scenariusze.map((x) => (x.klucz === scenariusz ? { ...x, dokumenty: x.dokumenty.filter((d) => d.klucz !== klucz) } : x));
  return wynik(await zapiszModul("wnioski", { ...u, scenariusze }, s.email), "Usunięto pozycję (pliki już przesłane zostają przy wniosku).", "/panel/wnioski");
}

export async function akcjaWniosekNadzor(zapytanieId: string, _: Stan, f: FormData): Promise<Stan> {
  const s = await nadzor();
  return wynik(await ustawWniosek(zapytanieId, { scenariusz: tekst(f, "scenariusz"), etap: tekst(f, "etap"), terminUzupelnienia: tekst(f, "terminUzupelnienia"), uwagi: tekst(f, "uwagi") }, { rodzaj: "nadzor", email: s.email }), "Zapisano wniosek.", "/panel/wnioski");
}

// ───────── 15b Opinie ─────────

export async function akcjaUstawieniaOpinii(_: Stan, f: FormData): Promise<Stan> {
  const s = await nadzor();
  const u = await wczytajModul("opinie");
  const w = await zapiszModul("opinie", { ...u, zbieranie: f.get("zbieranie") === "on", wplywNaRanking: f.get("wplywNaRanking") === "on", zasady: tekst(f, "zasady") }, s.email);
  return wynik(w, "Zapisano ustawienia opinii.", "/panel/opinie");
}

export async function akcjaModeracja(id: string, _: Stan, f: FormData): Promise<Stan> {
  const s = await nadzor();
  return wynik(await moderujOpinie(id, { decyzja: tekst(f, "decyzja") as "ZATWIERDZONA", powod: tekst(f, "powod") }, s.email), "Zapisano decyzję.", "/panel/opinie");
}

// ───────── 15e Finansowanie ─────────

export async function akcjaUstawieniaFinansowania(_: Stan, f: FormData): Promise<Stan> {
  const s = await nadzor();
  const u = await wczytajModul("finansowanie");
  const kwoty = ["kwotaMin", "kwotaMax", "pKwota", "pRata", "pProwizja", "pKoszt", "pDoZaplaty"].map((k) => grosze(f, k));
  if (kwoty.some((k) => Number.isNaN(k))) return { blad: "Niepoprawna kwota – wpisz np. 12 500,00." };
  const okresy = tekst(f, "okresy").split(/[\s,;]+/).filter(Boolean).map(Number);
  const [kwotaMinGrosze, kwotaMaxGrosze, kwotaKredytuGrosze, rataGrosze, prowizjaGrosze, calkowityKosztGrosze, calkowitaKwotaDoZaplatyGrosze] = kwoty;
  const w = await zapiszModul("finansowanie", {
    ...u, partner: tekst(f, "partner"), rrsoProc: liczba(f, "rrso"), oprocentowanieProc: liczba(f, "oprocentowanie"), prowizjaProc: liczba(f, "prowizja"),
    okresyMies: [...new Set(okresy)].sort((a, b) => a - b), kwotaMinGrosze, kwotaMaxGrosze,
    przyklad: {
      kwotaKredytuGrosze, okresMies: liczba(f, "pOkres"), liczbaRat: liczba(f, "pLiczbaRat"), rataGrosze, oprocentowanieProc: liczba(f, "pOprocentowanie"), rrsoProc: liczba(f, "pRrso"),
      prowizjaGrosze, calkowityKosztGrosze, calkowitaKwotaDoZaplatyGrosze, dataWyliczenia: tekst(f, "pData") || null,
    },
  }, s.email);
  return wynik(w, "Zapisano parametry finansowania.", "/panel/finansowanie");
}
