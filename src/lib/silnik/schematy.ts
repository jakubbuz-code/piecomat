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

/** Porównanie producentów: bez rozróżniania wielkości liter, z przycięciem i zwinięciem spacji. */
export const normalizujProducenta = (x: string) => x.trim().replace(/\s+/g, " ").toLocaleLowerCase("pl");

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
  const producent = normalizujProducenta(p.producent);
  const kandydaci = schematy
    .filter((r) => zatwierdzony(r) && normalizujProducenta(r.producent) === producent && r.kategorie.includes(p.kategoria) && (r.produkty.length === 0 || r.produkty.includes(p.slug)))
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

/** Status schematu pokazowego w seedzie: zatwierdzony tylko w trybie demo (DEMO_MODE=true), poza nim – szkic. */
export function stanSchematuZSeedu(r: Pick<RegulaSchematu, "status" | "zatwierdzil">, trybDemo: boolean, teraz = new Date()):
  { status: "ZATWIERDZONY" | "SZKIC"; zatwierdzil: string | null; zatwierdzono: Date | null } {
  return trybDemo && r.status === "zatwierdzony" && r.zatwierdzil
    ? { status: "ZATWIERDZONY", zatwierdzil: r.zatwierdzil, zatwierdzono: teraz }
    : { status: "SZKIC", zatwierdzil: null, zatwierdzono: null };
}

// ───────── Formularz panelu nadzoru ─────────

/** Limity pól formularza schematu (walidacja zod w akcjach panelu). */
export const LIMITY_SCHEMATU = {
  id: 64, nazwa: 200, producent: 120, kategorie: 30, slug: 120, produkty: 50, produktyTekst: 8000,
  elementy: 50, elementyTekst: 20000, opisElementu: 200, warunkiOpis: 300, dokument: 300, url: 500, notatka: 500,
} as const;

/** Identyfikator schematu z formularza (cuid albo demo-…). */
export const IdSchematu = z.string().trim().min(1, "Brak identyfikatora schematu.").max(LIMITY_SCHEMATU.id, "Niepoprawny identyfikator schematu.")
  .regex(/^[A-Za-z0-9_-]+$/, "Niepoprawny identyfikator schematu.");

/** Elementy z pola tekstowego: „rodzaj; ilość; opis; pojemność l (opcjonalnie); slug osprzętu (opcjonalnie)”. */
export function elementyZTekstu(tekst: string, znanyOsprzet?: string[]): { ok: true; elementy: ElementSchematu[] } | { ok: false; blad: string } {
  const elementy: ElementSchematu[] = [];
  const linie = tekst.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (linie.length > LIMITY_SCHEMATU.elementy) return { ok: false, blad: `Maksymalnie ${LIMITY_SCHEMATU.elementy} elementów schematu.` };
  for (const [i, linia] of linie.entries()) {
    const [rodzaj = "", ilosc = "", opis = "", poj = "", osprzet = ""] = linia.split(";").map((x) => x.trim());
    const nr = `Wiersz ${i + 1}`;
    if (!rodzajeElementow.some((r) => r.w === rodzaj)) return { ok: false, blad: `${nr}: nieznany rodzaj „${rodzaj}”.` };
    const n = Number(ilosc);
    if (!Number.isInteger(n) || n <= 0) return { ok: false, blad: `${nr}: ilość musi być dodatnią liczbą całkowitą.` };
    if (!opis) return { ok: false, blad: `${nr}: brak opisu.` };
    if (opis.length > LIMITY_SCHEMATU.opisElementu) return { ok: false, blad: `${nr}: opis może mieć maksymalnie ${LIMITY_SCHEMATU.opisElementu} znaków.` };
    if (osprzet.length > LIMITY_SCHEMATU.slug) return { ok: false, blad: `${nr}: zbyt długi slug osprzętu.` };
    if (osprzet && znanyOsprzet && !znanyOsprzet.includes(osprzet)) return { ok: false, blad: `${nr}: nie ma w bazie osprzętu „${osprzet}”.` };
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

const tekstPola = (max: number, nazwa: string) =>
  z.string().trim().max(max, `${nazwa}: maksymalnie ${max} znaków.`).optional().transform((v) => v ?? "");

/** Surowe pola formularza schematu (zod): limity długości i liczności. */
export const FormularzSchematuZ = z.object({
  nazwa: tekstPola(LIMITY_SCHEMATU.nazwa, "Nazwa schematu"),
  producent: tekstPola(LIMITY_SCHEMATU.producent, "Producent"),
  kategorie: z.array(z.string().max(LIMITY_SCHEMATU.slug)).max(LIMITY_SCHEMATU.kategorie, "Zbyt wiele kategorii."),
  produkty: tekstPola(LIMITY_SCHEMATU.produktyTekst, "Konkretne modele"),
  ogrzewanie: z.array(z.string().max(20)).max(ogrzewania.length, "Niepoprawne warunki ogrzewania."),
  uklad: tekstPola(20, "Układ instalacji"),
  warunkiOpis: tekstPola(LIMITY_SCHEMATU.warunkiOpis, "Warunki – opis"),
  elementy: tekstPola(LIMITY_SCHEMATU.elementyTekst, "Elementy"),
  zrodloDokument: tekstPola(LIMITY_SCHEMATU.dokument, "Dokument źródłowy"),
  zrodloUrl: tekstPola(LIMITY_SCHEMATU.url, "Adres dokumentu"),
  zrodloStrona: tekstPola(10, "Strona"),
  zrodloData: tekstPola(10, "Data dokumentu"),
  licencja: tekstPola(10, "Licencja"),
  notatka: tekstPola(LIMITY_SCHEMATU.notatka, "Notatka"),
});
export type PolaFormularzaSchematu = z.input<typeof FormularzSchematuZ>;

/** Katalog do sprawdzenia slugów: urządzenia (lista modeli) i osprzęt (element narzucony). */
export interface ZnanyKatalog { produkty: string[]; osprzet?: string[] }

/** Walidacja pól formularza schematu. Braki źródła są dozwolone w szkicu, ale blokują zatwierdzenie. */
export function schematZFormularza(
  wejscie: PolaFormularzaSchematu,
  znaneKategorie: string[],
  katalog: ZnanyKatalog,
): { ok: true; dane: DaneSchematuZFormularza } | { ok: false; blad: string } {
  const parsed = FormularzSchematuZ.safeParse(wejscie);
  if (!parsed.success) return { ok: false, blad: parsed.error.issues[0]?.message ?? "Niepoprawne dane formularza." };
  const p = parsed.data;
  if (!p.nazwa) return { ok: false, blad: "Podaj nazwę schematu." };
  if (!p.producent) return { ok: false, blad: "Podaj producenta." };
  const kategorie = p.kategorie.filter((k) => znaneKategorie.includes(k));
  const produkty = [...new Set(p.produkty.split(",").map((x) => x.trim()).filter(Boolean))];
  if (produkty.length > LIMITY_SCHEMATU.produkty) return { ok: false, blad: `Maksymalnie ${LIMITY_SCHEMATU.produkty} modeli w jednym schemacie.` };
  const nieznane = produkty.filter((x) => x.length > LIMITY_SCHEMATU.slug || !katalog.produkty.includes(x));
  if (nieznane.length) return { ok: false, blad: `Nie ma w katalogu modeli: ${nieznane.slice(0, 5).map((x) => x.slice(0, 40)).join(", ")}${nieznane.length > 5 ? "…" : ""}.` };
  const el = elementyZTekstu(p.elementy, katalog.osprzet);
  if (!el.ok) return el;
  const nStrona = p.zrodloStrona ? Number(p.zrodloStrona) : null;
  if (nStrona != null && (!Number.isInteger(nStrona) || nStrona <= 0)) return { ok: false, blad: "Strona dokumentu musi być dodatnią liczbą całkowitą." };
  const url = p.zrodloUrl;
  if (url && !/^https?:\/\//i.test(url)) return { ok: false, blad: "Adres dokumentu musi zaczynać się od http:// lub https://." };
  const d = p.zrodloData ? new Date(`${p.zrodloData}T00:00:00Z`) : null;
  if (d && Number.isNaN(d.getTime())) return { ok: false, blad: "Niepoprawna data dokumentu." };
  const licencja = (["ZIELONY", "ZOLTY", "CZERWONY"] as const).find((l) => l === p.licencja) ?? "CZERWONY";
  const warunki = WarunkiSchematu.parse({
    ogrzewanie: p.ogrzewanie.filter((o): o is (typeof ogrzewania)[number] => (ogrzewania as readonly string[]).includes(o)),
    uklad: p.uklad === "otwarty" || p.uklad === "zamkniety" ? p.uklad : null,
    opis: p.warunkiOpis,
  });
  return {
    ok: true,
    dane: {
      nazwa: p.nazwa, producent: p.producent.replace(/\s+/g, " "), kategorie, produkty,
      warunki, elementy: el.elementy, zrodloDokument: p.zrodloDokument || null, zrodloUrl: url || null, zrodloStrona: nStrona, zrodloData: d,
      licencja, notatka: p.notatka || null,
    },
  };
}
