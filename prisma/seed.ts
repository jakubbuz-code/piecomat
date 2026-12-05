/**
 * Seed bazy: taksonomia, definicje atrybutów, producenci i produkty z sekcji 5c (tylko nazwy, „do weryfikacji”),
 * województwa, pozycje prac oraz dane pokazowe (demo = true): DemoTherm, instalatorzy demo, przydziały.
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type Prisma } from "../src/generated/prisma/client";
import { atrybutyKategorii, kategorie, produkty } from "../src/lib/demo/katalog";
import { wojewodztwa } from "../src/lib/demo/regiony";
import { instalatorzy, przydzialy } from "../src/lib/demo/operacje";
import { pozycjePrac } from "../src/lib/demo/cenniki";

const p = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
const TN = { tak: "TAK", nie: "NIE", nieznane: "NIEZNANE" } as const;
const KL = { budzet: "BUDZET", srednia: "SREDNIA", premium: "PREMIUM" } as const;
const POZ = { musi: "MUSI", powinno: "POWINNO", nie_dotyczy: "NIE_DOTYCZY", do_weryfikacji: "DO_WERYFIKACJI" } as const;

async function main() {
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

  for (const pr of produkty) {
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

  for (const pz of pozycjePrac) await p.pozycjaPrac.upsert({ where: { klucz: pz.klucz }, update: {}, create: pz });

  for (const i of instalatorzy) {
    await p.instalator.upsert({
      where: { id: i.id }, update: {},
      create: { id: i.id, nazwa: i.nazwa, nip: i.nip, aktywny: i.aktywny, wstrzymany: i.wstrzymany, kategorie: i.kategorie, demo: true },
    });
  }
  const wojId = (n: string) => wojewodztwa.find((w) => w.nazwa === n)!.id;
  for (const pr of przydzialy) {
    await p.przydzial.upsert({ where: { id: pr.id }, update: {}, create: { id: pr.id, instalatorId: pr.instalatorId, wojewodztwoId: wojId(pr.woj), powiatId: pr.powiat, kolejnosc: pr.kolejnosc } });
  }
  console.log("Seed zakończony:", await p.produkt.count(), "produktów,", await p.instalator.count(), "instalatorów");
}

main().finally(() => p.$disconnect());
