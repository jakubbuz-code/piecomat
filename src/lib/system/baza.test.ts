/**
 * Zadania kontrolne na prawdziwej bazie: link 404 → uwaga na liście „do weryfikacji” (bez zmiany danych produktu),
 * wiekowa cena (tylko gdy próg ustawiony), ZUM z adaptera-atrapy, rozpatrzenie i brak ponownego otwarcia tego samego stanu.
 */
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";
import { polaczTestowo } from "@/lib/testy/baza";
import { domyslneUstawieniaSystemu } from "./ustawienia";
import { atrapaZum } from "./zum";
import type { KlientHttp } from "./kontrole";

vi.mock("server-only", () => ({}));

const p = await polaczTestowo();
const sufiks = randomUUID().slice(0, 8);
// Data w przeszłości: wpisy testu łatwo odróżnić i usunąć; prawdziwe sprawdzenia (nowsze) nie są ponawiane.
const T = new Date("2001-02-03T04:05:06Z");
const URL_ZLY = `https://producent-testowy-${sufiks}.pl/dtr.pdf`;
const URL_DOBRY = `https://producent-testowy-${sufiks}.pl/karta.pdf`;
const atrapa: KlientHttp = { zadanie: async (_m, url) => ({ status: url === URL_ZLY ? 404 : 200, blad: null }) };
let produktId = "";

describe.skipIf(!p)("zadania kontrolne (baza)", async () => {
  const { kontrolaCen, kontrolaLinkow, kontrolaZum, rozpatrzUwage } = await import("./serwer");

  it("przygotowanie produktu testowego", async () => {
    const kat = await p!.kategoria.create({ data: { slug: `test-kontrole-${sufiks}`, nazwa: "Test kontroli" } });
    const prod = await p!.producent.create({ data: { nazwa: `Producent testowy ${sufiks}` } });
    const pr = await p!.produkt.create({ data: { producentId: prod.id, kategoriaId: kat.id, model: `Model ${sufiks}`, slug: `test-kontrole-${sufiks}`, sourceUrl: URL_DOBRY } });
    produktId = pr.id;
    await p!.dokument.create({ data: { produktId, rodzaj: "dtr", nazwa: "DTR", url: URL_ZLY } });
    await p!.cena.create({ data: { produktId, sprzedazBrutto: 1, zrodlo: "test", obowiazujeOd: new Date("2000-01-01T00:00:00Z") } });
  });

  it("link 404 trafia na listę do weryfikacji; działający nie", async () => {
    const w = await kontrolaLinkow({ ...domyslneUstawieniaSystemu, linkiNaPrzebieg: 1000 }, T, atrapa);
    expect(w!.sprawdzono).toBeGreaterThanOrEqual(2);
    const uwagi = await p!.uwagaKontrolna.findMany({ where: { produktId, rodzaj: "LINK_DOKUMENTU" } });
    expect(uwagi).toHaveLength(1);
    expect(uwagi[0]).toMatchObject({ status: "OTWARTA", odcisk: "http:404" });
    expect((uwagi[0].szczegoly as { url: string }).url).toBe(URL_ZLY);
    const produkt = await p!.produkt.findUniqueOrThrow({ where: { id: produktId } });
    expect(produkt.status).toBe("DO_WERYFIKACJI"); // bez zmian
  });

  it("wiek cen: null = brak kontroli; z progiem – uwaga", async () => {
    expect(await kontrolaCen({ ...domyslneUstawieniaSystemu, cenyMaksWiekDni: null }, T)).toBeNull();
    await kontrolaCen({ ...domyslneUstawieniaSystemu, cenyMaksWiekDni: 30 }, T);
    const u = await p!.uwagaKontrolna.findFirstOrThrow({ where: { produktId, rodzaj: "WIEK_CENY" } });
    expect(u.status).toBe("OTWARTA");
  });

  it("ZUM z atrapy: rozbieżność → uwaga; po rozpatrzeniu ten sam stan nie otwiera jej ponownie", async () => {
    const u = { ...domyslneUstawieniaSystemu, zumWlaczone: true };
    expect(await kontrolaZum({ ...u, zumWlaczone: false }, T, atrapaZum([]))).toBeNull();
    await kontrolaZum(u, T, atrapaZum([{ producent: `Producent testowy ${sufiks}`, model: `Model ${sufiks}` }]));
    const uw = await p!.uwagaKontrolna.findFirstOrThrow({ where: { produktId, rodzaj: "LISTA_ZUM" } });
    expect(uw.odcisk).toBe("jest:NIEZNANE");
    expect(await rozpatrzUwage(uw.id, "test@piecomat.pl", "sprawdzone")).toBe(true);
    await kontrolaZum(u, T, atrapaZum([{ producent: `Producent testowy ${sufiks}`, model: `Model ${sufiks}` }]));
    expect((await p!.uwagaKontrolna.findUniqueOrThrow({ where: { id: uw.id } })).status).toBe("ROZPATRZONA");
    const produkt = await p!.produkt.findUniqueOrThrow({ where: { id: produktId } });
    expect(produkt.listaZum).toBe("NIEZNANE"); // kontrola nie ustawia statusu sama
  });
});

afterAll(async () => {
  if (!p) return;
  await p.uwagaKontrolna.deleteMany({ where: { OR: [{ produktId: produktId || "-" }, { wykryto: T }] } });
  await p.sprawdzenieLinku.deleteMany({ where: { sprawdzono: T } });
  await p.logAudytu.deleteMany({ where: { akcja: "kontrola.rozpatrzono", zmiany: { path: ["kto"], equals: "test@piecomat.pl" } } });
  if (produktId) {
    await p.cena.deleteMany({ where: { produktId } });
    await p.dokument.deleteMany({ where: { produktId } });
    await p.produkt.delete({ where: { id: produktId } });
  }
  await p.producent.deleteMany({ where: { nazwa: `Producent testowy ${sufiks}` } });
  await p.kategoria.deleteMany({ where: { slug: `test-kontrole-${sufiks}` } });
  await p.$disconnect();
});
