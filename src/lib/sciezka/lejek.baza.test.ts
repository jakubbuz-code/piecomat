/** Raport lejka na prawdziwej bazie: unikalne przebiegi, kroki przewodnika, zapytania wg kanału (zakres w 2001 r. – izolacja). */
import { afterAll, describe, expect, it, vi } from "vitest";
import { polaczTestowo } from "@/lib/testy/baza";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ db: () => p, bazaDostepna: () => true }));

const p = await polaczTestowo();
const { liczbyLejka, zapytaniaWgKanalu } = await import("./serwer");
const od = new Date("2001-03-01T00:00:00Z");
const doWyl = new Date("2001-03-02T00:00:00Z");
const kiedy = new Date("2001-03-01T12:00:00Z");
const numery: string[] = [];

afterAll(async () => {
  if (!p) return;
  await p.zdarzenieSciezki.deleteMany({ where: { kiedy: { gte: od, lt: doWyl } } });
  await p.zapytanie.deleteMany({ where: { numer: { in: numery } } });
  await p.$disconnect();
});

describe.skipIf(!p)("lejek – baza", () => {
  it("liczy zdarzenia i unikalne przebiegi per etap i krok; zapytania wg kanału", async () => {
    const a = "aaaaaaaaaaaaaaaaaaaa", b = "bbbbbbbbbbbbbbbbbbbb";
    await p!.zdarzenieSciezki.createMany({ data: [
      { etap: "PRZEWODNIK_START", przebieg: a, kiedy }, { etap: "PRZEWODNIK_START", przebieg: a, kiedy }, { etap: "PRZEWODNIK_START", przebieg: b, kiedy },
      { etap: "PRZEWODNIK_KROK", krok: 1, przebieg: a, kiedy }, { etap: "PRZEWODNIK_KROK", krok: 2, przebieg: a, kiedy },
      { etap: "ZAPYTANIE", kiedy }, { etap: "ZAPYTANIE", kiedy },
    ] });
    const w = await liczbyLejka(od, doWyl);
    const znajdz = (etap: string, krok: number | null = null) => w.find((x) => x.etap === etap && x.krok === krok);
    expect(znajdz("PRZEWODNIK_START")).toMatchObject({ zdarzenia: 3, przebiegi: 2 });
    expect(znajdz("PRZEWODNIK_KROK", 2)).toMatchObject({ zdarzenia: 1, przebiegi: 1 });
    expect(znajdz("ZAPYTANIE")).toMatchObject({ zdarzenia: 2, przebiegi: 2 });

    const numer = `TEST-L-${Date.now()}`;
    numery.push(numer);
    await p!.zapytanie.create({ data: { numer, imie: "Test", telefon: "600000000", kodPocztowy: "00-001", daneDomu: {}, utworzono: kiedy, atrybucja: { kanal: "wyszukiwarka" }, przyjeto: kiedy } });
    expect(await zapytaniaWgKanalu(od, doWyl)).toEqual([{ kanal: "wyszukiwarka", zapytania: 1, przyjete: 1 }]);
  });
});
