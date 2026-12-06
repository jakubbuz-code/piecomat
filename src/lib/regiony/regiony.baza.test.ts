/** Słownik kodów pocztowych na prawdziwej bazie: import, lokalizacja, brak zgadywania dla nieznanych kodów. */
import { afterAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("react", async (orig) => ({ ...(await orig<typeof import("react")>()), cache: <T,>(f: T) => f }));

const wlaczone = !!process.env.DATABASE_URL && process.env.POMIN_TESTY_BAZY !== "1";

describe.runIf(wlaczone)("regiony – kody pocztowe w bazie", async () => {
  const { db } = await import("@/lib/db");
  const { importujKody, lokalizacja } = await import("./serwer");
  const { parsujPlikKodow } = await import("./kody");
  const KOD = "39-998", TERYT = "1299981", POW = "1299";

  afterAll(async () => {
    await db().kodPocztowy.deleteMany({ where: { kod: { in: [KOD, "39-997"] } } });
    await db().gmina.deleteMany({ where: { powiatId: POW } });
    await db().powiat.deleteMany({ where: { id: POW } });
  });

  it("nieznany kod = null (bez domyślnego województwa)", async () => {
    await db().kodPocztowy.deleteMany({ where: { kod: KOD } });
    const poprzedni = process.env.DEMO_MODE;
    process.env.DEMO_MODE = "false";
    expect(await lokalizacja(KOD)).toBeNull();
    process.env.DEMO_MODE = poprzedni;
  });

  it("import zapisuje kod, gminę i powiat; lokalizacja czyta z bazy", async () => {
    const { wiersze, bledy } = parsujPlikKodow(`kod_pocztowy;teryt_gminy;gmina;powiat;wojewodztwo;strefa_klimatyczna\n${KOD};${TERYT};Testowo;testowy;małopolskie;3\n39-997;${TERYT};Testowo;testowy;mazowieckie;\n`);
    const w = await importujKody(wiersze, bledy);
    expect(w.zapisano).toBe(1);
    expect(w.bledy).toHaveLength(1); // mazowieckie ≠ TERYT 12
    expect(await lokalizacja("39998")).toEqual({ kod: KOD, wojewodztwo: "małopolskie", powiat: "testowy", gmina: "Testowo", strefa: 3, demo: false });
  });

  it("ponowny import bez strefy nie kasuje strefy", async () => {
    const { wiersze } = parsujPlikKodow(`kod_pocztowy;teryt_gminy;gmina;powiat;wojewodztwo\n${KOD};${TERYT};Testowo;testowy;małopolskie\n`);
    await importujKody(wiersze);
    expect((await lokalizacja(KOD))?.strefa).toBe(3);
  });

  it("kod z różnymi TERYT w pliku – konflikt: nie mapujemy, wcześniejsze mapowanie usunięte (kolejka ręczna)", async () => {
    const { wiersze, bledy } = parsujPlikKodow(`kod_pocztowy;teryt_gminy;gmina;powiat;wojewodztwo\n${KOD};${TERYT};Testowo;testowy;małopolskie\n${KOD};1299982;Inna;testowy;małopolskie\n`);
    const { podgladImportuKodow } = await import("./serwer");
    const p = await podgladImportuKodow(wiersze, bledy);
    expect(p.konflikty).toEqual([{ kod: KOD, teryty: [TERYT, "1299982"], linie: [2, 3] }]);
    expect(p.istniejaceKonfliktowe).toBe(1);
    expect(await db().kodPocztowy.count({ where: { kod: KOD } })).toBe(1); // podgląd niczego nie zapisuje
    const w = await importujKody(wiersze, bledy);
    expect(w.zapisano).toBe(0);
    expect(w.usunietoKonfliktowych).toBe(1);
    expect(await db().kodPocztowy.count({ where: { kod: KOD } })).toBe(0);
  });
});
