/** Szczegóły zapytania dla nadzoru z bazy: dane, zgody z wersją treści i log dostarczenia. */
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("server-only", () => ({}));

const wlaczone = !!process.env.DATABASE_URL && process.env.POMIN_TESTY_BAZY !== "1";

describe.runIf(wlaczone)("panel – szczegóły zapytania z bazy", async () => {
  const { db } = await import("@/lib/db");
  const { SzczegolyZapytaniaZBazy } = await import("./SzczegolyZapytaniaZBazy");
  const id = randomUUID().slice(0, 8).toUpperCase();
  const z = await db().zapytanie.create({
    data: {
      numer: `PCM-TS-${id}`, imie: "Testowy", telefon: "500000001", kodPocztowy: "39-999", daneDomu: { metraz: 140 },
      zgody: { create: [{ rodzaj: "kontakt_telefoniczny", udzielona: true, wersjaTresci: 7, ip: "203.0.113.9", formularz: "zapytanie" }] },
      dostarczenia: { create: [{ kanal: "email:awaryjny", status: "MAIL_AWARYJNY", proby: 3, kluczIdempotencji: `ts-${id}` }] },
    },
  });
  afterAll(async () => {
    await db().zgoda.deleteMany({ where: { zapytanieId: z.id } });
    await db().dostarczenie.deleteMany({ where: { zapytanieId: z.id } });
    await db().zapytanie.delete({ where: { id: z.id } });
  });

  it("pokazuje dane, zgody (wersja, IP) i dostarczenia; brak regionu = do weryfikacji", async () => {
    const html = renderToStaticMarkup((await SzczegolyZapytaniaZBazy({ numer: z.numer }))!);
    expect(html).toContain(z.numer);
    expect(html).toContain("kontakt telefoniczny");
    expect(html).toContain("203.0.113.9");
    expect(html).toContain(">7<");
    expect(html).toContain("email:awaryjny");
    expect(html).toContain("kod spoza słownika (do weryfikacji)");
    expect(html).toContain("kolejka ręczna");
  });

  it("nieznany numer = null", async () => {
    expect(await SzczegolyZapytaniaZBazy({ numer: "PCM-NIE-MA" })).toBeNull();
  });
});
