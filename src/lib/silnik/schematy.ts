/**
 * Schematy montażowe producentów → reguły doboru (sekcja 8). Czyste funkcje, bez bazy.
 *
 * Regułę przygotowuje się jako SZKIC (ze źródłem: dokument producenta i strona), a używa jej silnik
 * dopiero po zatwierdzeniu przez nadzór techniczny. Niezatwierdzony (lub wycofany) schemat nie jest używany.
 * Gdy producent nie podaje schematu dla danego układu – zestaw „do weryfikacji”, bez automatycznego doboru osprzętu.
 */
import { z } from "zod";
import type { Ogrzewanie } from "@/lib/dobor";
import type { Licencja, Produkt } from "@/lib/typy";

export const rodzajeElementow = [
  { w: "bufor", e: "bufor / sprzęgło hydrauliczne" },
  { w: "zasobnik", e: "zasobnik C.W.U." },
  { w: "zawor", e: "zawór mieszający / czterodrogowy" },
  { w: "pompa", e: "pompa obiegowa / grupa pompowa" },
  { w: "naczynie", e: "naczynie wzbiorcze" },
  { w: "zabezpieczenie", e: "zabezpieczenia" },
  { w: "sterownik", e: "sterownik" },
  { w: "czujnik", e: "czujnik" },
  { w: "inne", e: "inny element" },
] as const;

export const ElementSchematu = z.object({
  rodzaj: z.string().min(1),
  ilosc: z.number().int().positive(),
  opis: z.string().min(1),
  /** Pojemność wymagana przez producenta [l] (bufor, zasobnik) – tylko z dokumentu; null = brak w schemacie. */
  pojemnoscL: z.number().positive().nullable().default(null),
  /** Slug konkretnego osprzętu narzuconego przez producenta; null = dobór w trzech wersjach (klasa). */
  osprzet: z.string().nullable().default(null),
});
export type ElementSchematu = z.infer<typeof ElementSchematu>;

export const ogrzewania = ["grzejniki", "podlogowka", "mieszane"] as const;
export const WarunkiSchematu = z.object({
  /** Dozwolone rodzaje ogrzewania; pusta lista = bez ograniczeń. */
  ogrzewanie: z.array(z.enum(ogrzewania)).default([]),
  /** Układ instalacji wymagany przez schemat; null = dowolny. */
  uklad: z.enum(["otwarty", "zamkniety"]).nullable().default(null),
  opis: z.string().default(""),
});
export type WarunkiSchematu = z.infer<typeof WarunkiSchematu>;

export type StatusSchematu = "szkic" | "zatwierdzony" | "wycofany";
export const etykietyStatusuSchematu: Record<StatusSchematu, string> = {
  szkic: "szkic – nieużywany", zatwierdzony: "zatwierdzony", wycofany: "wycofany – nieużywany",
};

export interface RegulaSchematu {
  id: string;
  nazwa: string;
  producent: string;
  kategorie: string[];
  /** Slugi urządzeń; pusta lista = wszystkie urządzenia producenta w kategoriach. */
  produkty: string[];
  warunki: WarunkiSchematu;
  elementy: ElementSchematu[];
  zrodlo: { dokument: string | null; url: string | null; strona: number | null; data: string | null; licencja: Licencja };
  status: StatusSchematu;
  zatwierdzil: string | null;
  przygotowal: string | null;
  notatka: string | null;
  demo: boolean;
}

export const zatwierdzony = (r: RegulaSchematu) => r.status === "zatwierdzony" && !!r.zatwierdzil;

export function parsujElementy(json: unknown): ElementSchematu[] {
  const w = z.array(ElementSchematu).safeParse(json);
  return w.success ? w.data : [];
}
export function parsujWarunki(json: unknown): WarunkiSchematu {
  const w = WarunkiSchematu.safeParse(json ?? {});
  return w.success ? w.data : WarunkiSchematu.parse({});
}

type RekordSchematu = {
  id: string; nazwa: string; producent: string; kategorie: string[]; produkty: string[]; warunki: unknown; elementy: unknown;
  zrodloDokument: string | null; zrodloUrl: string | null; zrodloStrona: number | null; zrodloData: Date | null;
  licencja: "ZIELONY" | "ZOLTY" | "CZERWONY"; status: "SZKIC" | "ZATWIERDZONY" | "WYCOFANY";
  zatwierdzil: string | null; przygotowal: string | null; notatka: string | null; demo: boolean;
};

export function parsujSchemat(r: RekordSchematu): RegulaSchematu {
  return {
    id: r.id, nazwa: r.nazwa, producent: r.producent, kategorie: r.kategorie, produkty: r.produkty,
    warunki: parsujWarunki(r.warunki), elementy: parsujElementy(r.elementy),
    zrodlo: { dokument: r.zrodloDokument, url: r.zrodloUrl, strona: r.zrodloStrona, data: r.zrodloData?.toISOString().slice(0, 10) ?? null, licencja: r.licencja.toLowerCase() as Licencja },
    status: r.status.toLowerCase() as StatusSchematu, zatwierdzil: r.zatwierdzil, przygotowal: r.przygotowal, notatka: r.notatka, demo: r.demo,
  };
}

/** Warunki zatwierdzenia: źródło (dokument + strona), kategoria i co najmniej jeden element. */
export function brakiDoZatwierdzenia(r: Pick<RegulaSchematu, "zrodlo" | "kategorie" | "elementy">): string[] {
  const b: string[] = [];
  if (!r.zrodlo.dokument?.trim()) b.push("Brak dokumentu źródłowego producenta.");
  if (r.zrodlo.strona == null) b.push("Brak strony dokumentu.");
  if (!r.kategorie.length) b.push("Brak kategorii urządzeń.");
  if (!r.elementy.length) b.push("Brak elementów schematu.");
  return b;
}

export interface KontekstSchematu {
  /** Rodzaj ogrzewania z doboru; undefined = nieznany (np. kalkulator). */
  ogrzewanie?: Ogrzewanie;
  uklad?: "otwarty" | "zamkniety" | null;
}

export interface DopasowanieSchematu {
  schemat: RegulaSchematu | null;
  /** Warunki schematu, których nie da się sprawdzić automatycznie – do potwierdzenia przez instalatora. */
  uwagi: string[];
  /** Powód braku schematu (do weryfikacji). */
  powod: string | null;
}

const etykietaOgrzewania: Record<(typeof ogrzewania)[number], string> = { grzejniki: "grzejniki", podlogowka: "podłogówka", mieszane: "grzejniki + podłogówka" };
export const opisOgrzewan = (o: readonly (typeof ogrzewania)[number][]) => o.map((x) => etykietaOgrzewania[x]).join(", ");

/**
 * Zatwierdzony schemat producenta dla urządzenia i układu. Kolejność: schemat przypisany do konkretnego modelu
 * przed ogólnym dla producenta i kategorii. Schemat z niespełnionym warunkiem (np. tylko podłogówka) jest pomijany.
 */
export function dopasujSchemat(p: Pick<Produkt, "slug" | "producent" | "kategoria">, schematy: RegulaSchematu[], k: KontekstSchematu = {}): DopasowanieSchematu {
  const kandydaci = schematy
    .filter((r) => zatwierdzony(r) && r.producent === p.producent && r.kategorie.includes(p.kategoria) && (r.produkty.length === 0 || r.produkty.includes(p.slug)))
    .sort((a, b) => Number(b.produkty.length > 0) - Number(a.produkty.length > 0));
  let pominiete = 0;
  for (const r of kandydaci) {
    const uwagi: string[] = [];
    const og = r.warunki.ogrzewanie;
    if (og.length) {
      if (k.ogrzewanie && k.ogrzewanie !== "nie_wiem") {
        if (!og.includes(k.ogrzewanie)) { pominiete++; continue; }
      } else {
        uwagi.push(`Schemat producenta dotyczy układu: ${opisOgrzewan(og)} – instalator potwierdzi rodzaj ogrzewania.`);
      }
    }
    if (r.warunki.uklad) {
      if (k.uklad) { if (k.uklad !== r.warunki.uklad) { pominiete++; continue; } }
      else uwagi.push(`Schemat producenta wymaga układu ${r.warunki.uklad === "otwarty" ? "otwartego" : "zamkniętego"} – do potwierdzenia przez instalatora.`);
    }
    return { schemat: r, uwagi, powod: null };
  }
  return {
    schemat: null,
    uwagi: [],
    powod: pominiete
      ? "Producent nie podaje schematu dla tego układu instalacji – zestaw do weryfikacji instalatora, bez automatycznego doboru osprzętu."
      : "Brak zatwierdzonego schematu producenta – zestaw do weryfikacji instalatora, bez automatycznego doboru osprzętu.",
  };
}

/** Zgodność wstecz: zatwierdzony schemat dla urządzenia (bez kontekstu układu). */
export const regulaDla = (p: Pick<Produkt, "slug" | "producent" | "kategoria">, schematy: RegulaSchematu[]) => dopasujSchemat(p, schematy).schemat;

const el = (rodzaj: string, ilosc: number, opis: string, pojemnoscL: number | null = null): ElementSchematu => ({ rodzaj, ilosc, opis, pojemnoscL, osprzet: null });
const zrodloDemo = (dokument: string, strona: number) => ({ dokument, url: null, strona, data: null, licencja: "czerwony" as const });

/**
 * Schematy POKAZOWE fazy A (fikcyjny producent DemoTherm) – seed demo i podgląd bez bazy. Zawsze `demo: true`.
 */
export const regulySchematowPokazowe: RegulaSchematu[] = [
  {
    id: "demo-s1", nazwa: "Kocioł pellet + zawór 4D + zasobnik C.W.U.", producent: "DemoTherm", kategorie: ["kociol-pellet"], produkty: [],
    warunki: { ogrzewanie: [], uklad: null, opis: "układ zamknięty, grzejniki lub mieszane (demo)" },
    elementy: [el("zawor", 1, "zawór czterodrogowy"), el("pompa", 2, "grupa pompowa C.O. i C.W.U."), el("naczynie", 1, "naczynie wzbiorcze"), el("zabezpieczenie", 1, "zabezpieczenia kotła"), el("zasobnik", 1, "zasobnik C.W.U.")],
    zrodlo: zrodloDemo("Katalog schematów DemoTherm (demo)", 12), status: "zatwierdzony", zatwierdzil: "nadzor@demo", przygotowal: "seed (demo)", notatka: null, demo: true,
  },
  {
    id: "demo-s2", nazwa: "Kocioł zgazowujący + bufor", producent: "DemoTherm", kategorie: ["kociol-zgazowujacy-drewno"], produkty: [],
    warunki: { ogrzewanie: [], uklad: null, opis: "bufor wymagany przez producenta (demo)" },
    elementy: [el("bufor", 1, "bufor ciepła"), el("zawor", 1, "zawór mieszający"), el("pompa", 2, "pompy obiegowe"), el("zabezpieczenie", 1, "zabezpieczenia kotła"), el("zasobnik", 1, "zasobnik C.W.U.")],
    zrodlo: zrodloDemo("DTR DemoTherm Wood (demo)", 31), status: "zatwierdzony", zatwierdzil: "nadzor@demo", przygotowal: "seed (demo)", notatka: null, demo: true,
  },
  {
    id: "demo-s3", nazwa: "Pompa ciepła monoblok + sprzęgło + zasobnik", producent: "DemoTherm", kategorie: ["pompa-ciepla-powietrze-woda"], produkty: [],
    warunki: { ogrzewanie: ["grzejniki", "podlogowka", "mieszane"], uklad: null, opis: "grzejniki, podłogówka lub mieszane (demo)" },
    elementy: [el("bufor", 1, "sprzęgło hydrauliczne / bufor"), el("naczynie", 1, "naczynie wzbiorcze"), el("zasobnik", 1, "zasobnik C.W.U. z powiększoną wężownicą")],
    zrodlo: zrodloDemo("Instrukcja montażu DemoTherm Air (demo)", 18), status: "zatwierdzony", zatwierdzil: "nadzor@demo", przygotowal: "seed (demo)", notatka: null, demo: true,
  },
  {
    id: "demo-s4", nazwa: "Kocioł gazowy + zasobnik C.W.U.", producent: "DemoTherm", kategorie: ["kociol-gazowy"], produkty: [],
    warunki: { ogrzewanie: [], uklad: null, opis: "gaz sieciowy (demo)" },
    elementy: [el("zasobnik", 1, "zasobnik C.W.U."), el("naczynie", 1, "naczynie wzbiorcze")],
    zrodlo: zrodloDemo("Instrukcja DemoTherm Gaz (demo)", 9), status: "szkic", zatwierdzil: null, przygotowal: "seed (demo)", notatka: null, demo: true,
  },
];

// ───────── Formularz panelu nadzoru ─────────

/** Elementy z pola tekstowego: „rodzaj; ilość; opis; pojemność l (opcjonalnie); slug osprzętu (opcjonalnie)”. */
export function elementyZTekstu(tekst: string): { ok: true; elementy: ElementSchematu[] } | { ok: false; blad: string } {
  const elementy: ElementSchematu[] = [];
  const linie = tekst.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  for (const [i, linia] of linie.entries()) {
    const [rodzaj = "", ilosc = "", opis = "", poj = "", osprzet = ""] = linia.split(";").map((x) => x.trim());
    const nr = `Wiersz ${i + 1}`;
    if (!rodzajeElementow.some((r) => r.w === rodzaj)) return { ok: false, blad: `${nr}: nieznany rodzaj „${rodzaj}”.` };
    const n = Number(ilosc);
    if (!Number.isInteger(n) || n <= 0) return { ok: false, blad: `${nr}: ilość musi być dodatnią liczbą całkowitą.` };
    if (!opis) return { ok: false, blad: `${nr}: brak opisu.` };
    let pojemnoscL: number | null = null;
    if (poj) {
      pojemnoscL = Number(poj.replace(",", "."));
      if (!Number.isFinite(pojemnoscL) || pojemnoscL <= 0) return { ok: false, blad: `${nr}: pojemność musi być liczbą dodatnią (albo pusta).` };
    }
    elementy.push({ rodzaj, ilosc: n, opis, pojemnoscL, osprzet: osprzet || null });
  }
  return { ok: true, elementy };
}

export const elementyNaTekst = (e: ElementSchematu[]) =>
  e.map((x) => [x.rodzaj, x.ilosc, x.opis, x.pojemnoscL ?? "", x.osprzet ?? ""].join("; ").replace(/(; )+$/, "")).join("\n");

export interface DaneSchematuZFormularza {
  nazwa: string; producent: string; kategorie: string[]; produkty: string[]; warunki: WarunkiSchematu; elementy: ElementSchematu[];
  zrodloDokument: string | null; zrodloUrl: string | null; zrodloStrona: number | null; zrodloData: Date | null;
  licencja: "ZIELONY" | "ZOLTY" | "CZERWONY"; notatka: string | null;
}

/** Walidacja pól formularza schematu. Braki źródła są dozwolone w szkicu, ale blokują zatwierdzenie. */
export function schematZFormularza(
  p: { nazwa?: string; producent?: string; kategorie: string[]; produkty?: string; ogrzewanie: string[]; uklad?: string; warunkiOpis?: string; elementy?: string;
    zrodloDokument?: string; zrodloUrl?: string; zrodloStrona?: string; zrodloData?: string; licencja?: string; notatka?: string },
  znaneKategorie: string[],
): { ok: true; dane: DaneSchematuZFormularza } | { ok: false; blad: string } {
  const t = (x?: string) => (x ?? "").trim();
  if (!t(p.nazwa)) return { ok: false, blad: "Podaj nazwę schematu." };
  if (!t(p.producent)) return { ok: false, blad: "Podaj producenta." };
  const kategorie = p.kategorie.filter((k) => znaneKategorie.includes(k));
  const el = elementyZTekstu(p.elementy ?? "");
  if (!el.ok) return el;
  const strona = t(p.zrodloStrona);
  const nStrona = strona ? Number(strona) : null;
  if (nStrona != null && (!Number.isInteger(nStrona) || nStrona <= 0)) return { ok: false, blad: "Strona dokumentu musi być dodatnią liczbą całkowitą." };
  const url = t(p.zrodloUrl);
  if (url && !/^https?:\/\//i.test(url)) return { ok: false, blad: "Adres dokumentu musi zaczynać się od http:// lub https://." };
  const data = t(p.zrodloData);
  const d = data ? new Date(`${data}T00:00:00Z`) : null;
  if (d && Number.isNaN(d.getTime())) return { ok: false, blad: "Niepoprawna data dokumentu." };
  const licencja = (["ZIELONY", "ZOLTY", "CZERWONY"] as const).find((l) => l === p.licencja) ?? "CZERWONY";
  const warunki = WarunkiSchematu.parse({
    ogrzewanie: p.ogrzewanie.filter((o): o is (typeof ogrzewania)[number] => (ogrzewania as readonly string[]).includes(o)),
    uklad: p.uklad === "otwarty" || p.uklad === "zamkniety" ? p.uklad : null,
    opis: t(p.warunkiOpis).slice(0, 300),
  });
  return {
    ok: true,
    dane: {
      nazwa: t(p.nazwa).slice(0, 200), producent: t(p.producent).slice(0, 120), kategorie,
      produkty: t(p.produkty).split(",").map((x) => x.trim()).filter(Boolean),
      warunki, elementy: el.elementy, zrodloDokument: t(p.zrodloDokument) || null, zrodloUrl: url || null, zrodloStrona: nStrona, zrodloData: d,
      licencja, notatka: t(p.notatka).slice(0, 500) || null,
    },
  };
}
