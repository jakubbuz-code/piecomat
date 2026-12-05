/**
 * Seed bazy: taksonomia, definicje atrybutów, producenci i produkty z sekcji 5c (tylko nazwy, „do weryfikacji”),
 * województwa, pozycje prac oraz dane pokazowe (demo = true): DemoTherm, instalatorzy demo, przydziały, obszary działania,
 * stawki prac (cennik regionalny i instalatorów – przeniesione 1:1 z dawnego src/lib/demo/cenniki.ts).
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type Prisma } from "../src/generated/prisma/client";
import { atrybutyKategorii, kategorie, produkty } from "../src/lib/demo/katalog";
import { wojewodztwa } from "../src/lib/demo/regiony";
import { grupyWspolczynnikow, zapisWspolczynnikaZSeedu } from "../src/lib/silnik/wspolczynniki";
import { regulySchematowPokazowe, stanSchematuZSeedu } from "../src/lib/silnik/schematy";
import { PROGRAM, pustaRegula } from "../src/lib/dotacje/reguly";
import { instalatorzy, przydzialy } from "../src/lib/demo/operacje";
import { pozycjePrac } from "../src/lib/cenniki/pozycje";

const p = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
const TN = { tak: "TAK", nie: "NIE", nieznane: "NIEZNANE" } as const;
const KL = { budzet: "BUDZET", srednia: "SREDNIA", premium: "PREMIUM" } as const;
/**
 * Stawki pokazowe (demo = true) – te same wartości, które były w src/lib/demo/cenniki.ts w fazie A.
 * NIE są to stawki rynkowe; prawdziwe stawki wpisuje nadzór (cennik regionalny) i instalatorzy.
 */
const stawkiDemo: { pozycja: string; kwota: number; woj?: string; powiat?: string; instalatorId?: string }[] = [
  { pozycja: "demontaz", kwota: 900, woj: "małopolskie" },
  { pozycja: "montaz_kociol", kwota: 2800, woj: "małopolskie" },
  { pozycja: "montaz_pc", kwota: 5500, woj: "małopolskie" },
  { pozycja: "montaz_gaz", kwota: 2400, woj: "małopolskie" },
  { pozycja: "przylaczenie", kwota: 1200, woj: "małopolskie" },
  { pozycja: "uruchomienie", kwota: 600, woj: "małopolskie" },
  { pozycja: "rury_mb", kwota: 85, woj: "małopolskie" },
  { pozycja: "przebicie", kwota: 150, woj: "małopolskie" },
  { pozycja: "grzejnik", kwota: 350, woj: "małopolskie" },
  { pozycja: "wklad", kwota: 1800, woj: "małopolskie" },
  { pozycja: "zasobnik", kwota: 500, woj: "małopolskie" },
  { pozycja: "montaz_kociol", kwota: 3000, woj: "małopolskie", powiat: "nowotarski" },
  // Stawki instalatorów (demo)
  { pozycja: "montaz_kociol", kwota: 2600, woj: "małopolskie", powiat: "wielicki", instalatorId: "i1" },
  { pozycja: "montaz_pc", kwota: 5200, woj: "małopolskie", instalatorId: "i1" },
  { pozycja: "rury_mb", kwota: 95, instalatorId: "i1" },
  { pozycja: "montaz_pc", kwota: 7400, woj: "małopolskie", instalatorId: "i2" },
];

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
      create: { id: i.id, nazwa: i.nazwa, nip: i.nip, aktywny: i.aktywny, statusKonta: i.aktywny ? "AKTYWNY" : "ZGLOSZONY", wstrzymany: i.wstrzymany, kategorie: i.kategorie, demo: true },
    });
  }
  const wojId = (n: string) => wojewodztwa.find((w) => w.nazwa === n)!.id;
  for (const pr of przydzialy) {
    await p.przydzial.upsert({ where: { id: pr.id }, update: {}, create: { id: pr.id, instalatorId: pr.instalatorId, wojewodztwoId: wojId(pr.woj), powiatId: pr.powiat, kolejnosc: pr.kolejnosc } });
  }
  // Obszary działania instalatorów demo (z danych pokazowych src/lib/demo/operacje.ts).
  for (const i of instalatorzy) {
    if (await p.obszarDzialania.findFirst({ where: { instalatorId: i.id } })) continue;
    const obszary = i.wojewodztwa.flatMap((w) => (i.powiaty.length ? i.powiaty.map((pw) => ({ woj: w, powiat: pw.toLocaleLowerCase("pl") as string | null })) : [{ woj: w, powiat: null }]));
    await p.obszarDzialania.createMany({ data: obszary.map((o) => ({ instalatorId: i.id, wojewodztwoId: wojId(o.woj), powiatId: o.powiat })) });
  }

  // Stawki prac (demo) – tylko gdy tabela StawkaPrac jest pusta, żeby ponowny seed nie nadpisał prawdziwych stawek.
  if ((await p.stawkaPrac.count()) === 0) {
    const pozycje = await p.pozycjaPrac.findMany();
    const pozId = (k: string) => pozycje.find((x) => x.klucz === k)!.id;
    await p.stawkaPrac.createMany({
      data: stawkiDemo.map((s) => ({
        pozycjaId: pozId(s.pozycja), instalatorId: s.instalatorId ?? null, wojewodztwoId: s.woj ? wojId(s.woj) : null,
        powiatId: s.powiat ?? null, kwotaBrutto: s.kwota, zmienil: "seed (demo)", demo: true,
      })),
    });
  }

  // Reguły dotacji Czyste Powietrze – tylko gdy tabela pusta: wersja 1 z pustymi polami (do uzupełnienia z dokumentów NFOŚiGW).
  // Dane pokazowe dotacji nie istniały w fazie A (kwoty „do wyliczenia”), więc nie wpisujemy żadnych liczb.
  if ((await p.regulaDotacji.count()) === 0) {
    await p.regulaDotacji.create({
      data: { program: PROGRAM, wersja: 1, dane: pustaRegula() as Prisma.InputJsonValue, zatwierdzil: "seed", notatka: "Pusta wersja startowa – do uzupełnienia z dokumentów NFOŚiGW." },
    });
  }
  // Współczynniki doboru: wartości pokazowe fazy A (demo = true) – tylko dla grup bez zapisu w Konfiguracja.
  // Grupy ze specyfikacji (W/m², próg) działają bez zapisu; C.W.U. i zakres metrażu zostają puste („do weryfikacji”).
  // Zatwierdzone (używane w doborze) tylko w trybie demo; poza nim – szkic do przejrzenia przez nadzór (zatwierdzil = null).
  const trybDemo = process.env.DEMO_MODE === "true";
  for (const g of grupyWspolczynnikow) {
    if (!g.demo || (await p.konfiguracja.findUnique({ where: { klucz: g.klucz } }))) continue;
    const z = zapisWspolczynnikaZSeedu(g.demo, trybDemo);
    await p.konfiguracja.create({ data: { klucz: g.klucz, wartosc: z.wartosc as unknown as Prisma.InputJsonValue, zatwierdzil: z.zatwierdzil } });
  }

  // Schematy producentów: pokazowe reguły DemoTherm (demo = true) – tylko gdy tabela pusta. Zatwierdzone tylko przy DEMO_MODE=true.
  if ((await p.schematProducenta.count()) === 0) {
    for (const r of regulySchematowPokazowe) {
      await p.schematProducenta.create({
        data: {
          nazwa: r.nazwa, producent: r.producent, kategorie: r.kategorie, produkty: r.produkty,
          warunki: r.warunki as Prisma.InputJsonValue, elementy: r.elementy as unknown as Prisma.InputJsonValue,
          zrodloDokument: r.zrodlo.dokument, zrodloStrona: r.zrodlo.strona, licencja: "CZERWONY",
          // Poza trybem demo schematy pokazowe zostają szkicami (nieużywane w doborze do zatwierdzenia przez nadzór).
          ...stanSchematuZSeedu(r, trybDemo),
          przygotowal: r.przygotowal, demo: true,
        },
      });
    }
  }

  // Oferty dodatkowe (15f): kategorie z przykładów specyfikacji – wyłączone, bez partnera i bez adresu (uzupełnia właściciel).
  const pompy = ["pompa-ciepla-powietrze-woda", "pompa-ciepla-gruntowa", "pompa-ciepla-powietrze-powietrze"];
  const oferty = [
    { slug: "fotowoltaika", nazwa: "Fotowoltaika", pokazPrzyKategoriach: pompy, pokazGdyBrakOcieplenia: false },
    { slug: "pellet-abonament", nazwa: "Pellet w abonamencie", pokazPrzyKategoriach: ["kociol-pellet", "kociol-drewno-pellet"], pokazGdyBrakOcieplenia: false },
    { slug: "termomodernizacja", nazwa: "Termomodernizacja", pokazPrzyKategoriach: [], pokazGdyBrakOcieplenia: true },
    { slug: "okna", nazwa: "Okna", pokazPrzyKategoriach: [], pokazGdyBrakOcieplenia: true },
    { slug: "drzwi", nazwa: "Drzwi", pokazPrzyKategoriach: [], pokazGdyBrakOcieplenia: true },
    { slug: "audyt-energetyczny", nazwa: "Audyt energetyczny", pokazPrzyKategoriach: [], pokazGdyBrakOcieplenia: true },
  ];
  for (const [i, o] of oferty.entries()) {
    await p.kategoriaOferty.upsert({ where: { slug: o.slug }, update: {}, create: { ...o, kanal: "email", aktywna: false, kolejnosc: i, demo: true } });
  }

  // Reguł antysmogowych nie seedujemy – treść uzupełnia właściciel w /panel/przepisy.

  console.log("Seed zakończony:", await p.produkt.count(), "produktów,", await p.instalator.count(), "instalatorów");
}

main().finally(() => p.$disconnect());
