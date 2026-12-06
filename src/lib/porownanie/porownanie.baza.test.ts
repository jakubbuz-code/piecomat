/** Porównanie źródeł ciepła na bazie: założenia z panelu, PDF i załącznik do zapytania. */
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("react", async (orig) => ({ ...(await orig<typeof import("react")>()), cache: <T,>(f: T) => f }));
vi.mock("@/lib/pliki/katalog", () => ({ zapiszNaDysku: async () => `test-${randomUUID()}`, usunZDysku: async () => {}, czytajZDysku: async () => new Uint8Array() }));

const wlaczone = !!process.env.DATABASE_URL && process.env.POMIN_TESTY_BAZY !== "1";

describe.runIf(wlaczone)("porównanie źródeł ciepła – baza", async () => {
  const { db } = await import("@/lib/db");
  const { zachowajKonfiguracje } = await import("@/lib/testy/baza");
  const { porownanieZParametrow } = await import("./serwer");
  const { pdfPorownania } = await import("@/lib/pdf/porownanie");
  const { dolaczPorownanie } = await import("./zalacznik");
  const przywroc = await zachowajKonfiguracje(db() as never, "porownanie.ceny_energii");
  const przywrocHoryzont = await zachowajKonfiguracje(db() as never, "porownanie.horyzont");
  const id = randomUUID().slice(0, 8).toUpperCase();
  const z = await db().zapytanie.create({ data: { numer: `PCM-TP-${id}`, imie: "Test", telefon: "500000002", kodPocztowy: "39-999", daneDomu: {} } });

  afterAll(async () => {
    await db().plik.deleteMany({ where: { zapytanieId: z.id } });
    await db().zapytanie.delete({ where: { id: z.id } });
    await przywroc();
    await przywrocHoryzont();
  });

  it("bez zatwierdzonych cen: koszt roczny null (do weryfikacji); cena klienta przelicza", async () => {
    await db().konfiguracja.deleteMany({ where: { klucz: { in: ["porownanie.ceny_energii", "porownanie.horyzont"] } } });
    const bez = await porownanieZParametrow({ metraz: "140", rok: "1996-2008" });
    expect(bez.wiersze.every((w) => w.rocznyKoszt === null)).toBe(true);
    // Brak horyzontu w panelu: bez twardego 15 lat – brak kosztu łącznego i wykresu („Horyzont do weryfikacji”).
    expect(bez.horyzont).toBeNull();
    expect(bez.wykres).toEqual([]);
    expect(bez.wiersze.every((w) => w.kosztLaczny === null)).toBe(true);
    const pdfBez = await pdfPorownania(bez);
    expect(Buffer.from(pdfBez.slice(0, 5)).toString()).toBe("%PDF-");
    const zCena = await porownanieZParametrow({ metraz: "140", rok: "1996-2008", cena_prad: "1,2", lata: "10" });
    expect(zCena.ceny.prad).toBe(1.2);
    expect(zCena.zrodloCen.prad).toBe("klient");
    expect(zCena.horyzont).toBe(10);
    expect(zCena.zrodloHoryzontu).toBe("klient");
  });

  it("zatwierdzona cena z panelu jest używana", async () => {
    await db().konfiguracja.upsert({ where: { klucz: "porownanie.ceny_energii" }, update: { wartosc: { wartosc: { pellet: 0.5 } }, zatwierdzil: "test" }, create: { klucz: "porownanie.ceny_energii", wartosc: { wartosc: { pellet: 0.5 } }, zatwierdzil: "test" } });
    const d = await porownanieZParametrow({});
    expect(d.ceny.pellet).toBe(0.5);
    expect(d.ceny.prad).toBeNull();
  });

  it("PDF i załącznik do zapytania (zielony, rodzaj porownanie)", async () => {
    const pdf = await pdfPorownania(await porownanieZParametrow({ metraz: "120" }));
    expect(Buffer.from(pdf.slice(0, 5)).toString()).toBe("%PDF-");
    const plikId = await dolaczPorownanie(z.id, { metraz: "120", porownanie: "1" });
    const p = await db().plik.findUniqueOrThrow({ where: { id: plikId! } });
    expect(p).toMatchObject({ rodzaj: "porownanie", status: "ZIELONY", typ: "application/pdf", zapytanieId: z.id });
  });
});
