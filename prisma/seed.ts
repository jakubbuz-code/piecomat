/**
 * Seed DEMO (DEMO_MODE=true, środowisko pokazowe/testowe). Na produkcji: `npm run db:seed:produkcja` (prisma/seed-produkcja.ts).
 * Seed bazy: taksonomia, definicje atrybutów, producenci i produkty z sekcji 5c (tylko nazwy, „do weryfikacji”),
 * województwa, pozycje prac oraz dane pokazowe (demo = true): DemoTherm, instalatorzy demo, przydziały, obszary działania,
 * stawki prac (cennik regionalny i instalatorów – przeniesione 1:1 z dawnego src/lib/demo/cenniki.ts).
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type Prisma } from "../src/generated/prisma/client";
import { produkty } from "../src/lib/demo/katalog";
import { grupyWspolczynnikow, zapisWspolczynnikaZSeedu } from "../src/lib/silnik/wspolczynniki";
import { regulySchematowPokazowe, stanSchematuZSeedu } from "../src/lib/silnik/schematy";
import { instalatorzy, przydzialy } from "../src/lib/demo/operacje";
import { wgrajProdukty, wgrajSlowniki, wojId } from "./seed/slowniki";
import { wgrajOfertyPokazowe } from "../src/lib/gdzieKupic/seedDemo";

const p = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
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

async function main() {
  // Słowniki wspólne z seedem produkcyjnym (kategorie ofert z etykietą „demo”, jak dotąd).
  await wgrajSlowniki(p, { ofertyDemo: true });
  // Produkty pokazowe DemoTherm (demo = true).
  await wgrajProdukty(p, produkty.filter((pr) => pr.demo));

  for (const i of instalatorzy) {
    await p.instalator.upsert({
      where: { id: i.id }, update: {},
      create: { id: i.id, nazwa: i.nazwa, nip: i.nip, aktywny: i.aktywny, statusKonta: i.aktywny ? "AKTYWNY" : "ZGLOSZONY", wstrzymany: i.wstrzymany, kategorie: i.kategorie, demo: true },
    });
  }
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

  // „Gdzie kupić”: 3 fikcyjne sklepy pokazowe z ofertami dla produktów DemoTherm (demo = true).
  await wgrajOfertyPokazowe(p);

  console.log("Seed zakończony:", await p.produkt.count(), "produktów,", await p.instalator.count(), "instalatorów");
}

main().finally(() => p.$disconnect());
