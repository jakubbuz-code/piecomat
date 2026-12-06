/**
 * Słowniki i struktury konieczne do działania (seed produkcyjny i część seeda demo):
 * województwa, taksonomia kategorii, definicje atrybutów, producenci i produkty z sekcji 5c (tylko nazwy, „do weryfikacji”,
 * demo = false), pozycje prac BEZ stawek, pusta reguła dotacji v1 i kategorie ofert dodatkowych (wyłączone, bez partnera).
 * Żadnych danych pokazowych (demo = true), stawek, cen ani kont. Idempotentny: istniejące rekordy zostają bez zmian.
 * Treści prawne (zgody, regulamin sprzedaży) mają wersję 1 w kodzie – nie trzeba ich wgrywać.
 */
import type { PrismaClient, Prisma } from "../../src/generated/prisma/client";
import { atrybutyKategorii, kategorie, produkty } from "../../src/lib/demo/katalog";
import { wojewodztwa } from "../../src/lib/demo/regiony";
import { PROGRAM, pustaRegula } from "../../src/lib/dotacje/reguly";
import { pozycjePrac } from "../../src/lib/cenniki/pozycje";

const TN = { tak: "TAK", nie: "NIE", nieznane: "NIEZNANE" } as const;
const KL = { budzet: "BUDZET", srednia: "SREDNIA", premium: "PREMIUM" } as const;
const POZ = { musi: "MUSI", powinno: "POWINNO", nie_dotyczy: "NIE_DOTYCZY", do_weryfikacji: "DO_WERYFIKACJI" } as const;

export const wojId = (n: string) => wojewodztwa.find((w) => w.nazwa === n)!.id;

type Produkty = typeof produkty;

/** Wgrywa produkty (z producentami, ceną źródłową i wymaganiami kominowymi) – tylko gdy jeszcze ich nie ma. */
export async function wgrajProdukty(p: PrismaClient, lista: Produkty) {
  for (const pr of lista) {
    const producent = await p.producent.upsert({ where: { nazwa: pr.producent }, update: {}, create: { nazwa: pr.producent } });
    const kat = await p.kategoria.findUniqueOrThrow({ where: { slug: pr.kategoria } });
    const dane = {
      producentId: producent.id, kategoriaId: kat.id, model: pr.model, demo: pr.demo,
      klasa: pr.klasa ? KL[pr.klasa] : null, mocNominalnaKw: pr.mocKw, mocMinKw: pr.zakresMocy?.[0] ?? null, mocMaxKw: pr.zakresMocy?.[1] ?? null,
      gwarancjaLata: pr.gwarancjaLata, listaZum: TN[pr.listaZum], ekoprojekt: TN[pr.ekoprojekt], wymaga3Faz: TN[pr.wymaga3Faz],
      atrybuty: pr.atrybuty as Prisma.InputJsonValue, opis: pr.opis, zalety: pr.zalety, wady: pr.wady,
    };
    const prod = await p.produkt.upsert({ where: { slug: pr.slug }, update: {}, create: { slug: pr.slug, ...dane } });
    if (pr.cenaBrutto != null && !(await p.cena.findFirst({ where: { produktId: prod.id } }))) {
      await p.cena.create({ data: { produktId: prod.id, sprzedazBrutto: pr.cenaBrutto, zrodlo: pr.zrodloCeny ?? "demo" } });
    }
    if (!(await p.wymaganieKominowe.findFirst({ where: { produktId: prod.id } }))) {
      await p.wymaganieKominowe.createMany({ data: pr.wymogiKominowe.map((w) => ({ produktId: prod.id, klucz: w.klucz, wartosc: w.wartosc, poziom: POZ[w.poziom] })) });
    }
  }
}

/** Kategorie ofert dodatkowych (15f) – przykłady ze specyfikacji, wyłączone, bez partnera i bez adresu (uzupełnia właściciel). */
const pompy = ["pompa-ciepla-powietrze-woda", "pompa-ciepla-gruntowa", "pompa-ciepla-powietrze-powietrze"];
export const kategorieOfert = [
  { slug: "fotowoltaika", nazwa: "Fotowoltaika", pokazPrzyKategoriach: pompy, pokazGdyBrakOcieplenia: false },
  { slug: "pellet-abonament", nazwa: "Pellet w abonamencie", pokazPrzyKategoriach: ["kociol-pellet", "kociol-drewno-pellet"], pokazGdyBrakOcieplenia: false },
  { slug: "termomodernizacja", nazwa: "Termomodernizacja", pokazPrzyKategoriach: [], pokazGdyBrakOcieplenia: true },
  { slug: "okna", nazwa: "Okna", pokazPrzyKategoriach: [], pokazGdyBrakOcieplenia: true },
  { slug: "drzwi", nazwa: "Drzwi", pokazPrzyKategoriach: [], pokazGdyBrakOcieplenia: true },
  { slug: "audyt-energetyczny", nazwa: "Audyt energetyczny", pokazPrzyKategoriach: [], pokazGdyBrakOcieplenia: true },
];

/**
 * Słowniki wspólne dla seeda produkcyjnego i demo.
 * `ofertyDemo` – w seedzie demo kategorie ofert dostają etykietę „demo” (jak dotąd); w produkcyjnym demo = false.
 */
export async function wgrajSlowniki(p: PrismaClient, opcje: { ofertyDemo: boolean }) {
  for (const w of wojewodztwa) await p.wojewodztwo.upsert({ where: { id: w.id }, update: { nazwa: w.nazwa }, create: w });

  for (const [i, k] of kategorie.entries()) {
    const kat = await p.kategoria.upsert({
      where: { slug: k.slug },
      update: {},
      create: { slug: k.slug, nazwa: k.nazwa, poziom: k.poziom, sprzedazBezMontazu: k.sprzedazBezMontazu, kolejnosc: i },
    });
    for (const a of atrybutyKategorii[k.slug] ?? []) {
      await p.definicjaAtrybutu.upsert({
        where: { kategoriaId_klucz: { kategoriaId: kat.id, klucz: a.klucz } },
        update: {},
        create: { kategoriaId: kat.id, klucz: a.klucz, etykieta: a.etykieta, jednostka: a.jednostka, typ: "tekst", kierunek: a.kierunek },
      });
    }
  }

  // Produkty z sekcji 5c: tylko nazwy, wszystkie parametry puste („do weryfikacji”), demo = false.
  await wgrajProdukty(p, produkty.filter((pr) => !pr.demo));

  // Pozycje prac (słownik) – bez stawek; stawki wpisuje nadzór (cennik regionalny) i instalatorzy.
  for (const pz of pozycjePrac) await p.pozycjaPrac.upsert({ where: { klucz: pz.klucz }, update: {}, create: pz });

  // Reguły dotacji Czyste Powietrze – tylko gdy tabela pusta: wersja 1 z pustymi polami (do uzupełnienia z dokumentów NFOŚiGW).
  if ((await p.regulaDotacji.count()) === 0) {
    await p.regulaDotacji.create({
      data: { program: PROGRAM, wersja: 1, dane: pustaRegula() as Prisma.InputJsonValue, zatwierdzil: "seed", notatka: "Pusta wersja startowa – do uzupełnienia z dokumentów NFOŚiGW." },
    });
  }

  for (const [i, o] of kategorieOfert.entries()) {
    await p.kategoriaOferty.upsert({ where: { slug: o.slug }, update: {}, create: { ...o, kanal: "email", aktywna: false, kolejnosc: i, demo: opcje.ofertyDemo } });
  }
  // Reguł antysmogowych nie seedujemy – treść uzupełnia właściciel w /panel/przepisy.
}
