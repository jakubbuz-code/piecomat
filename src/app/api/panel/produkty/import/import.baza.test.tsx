/** Import urządzeń z CSV na prawdziwej bazie: podgląd nic nie zapisuje, import tworzy / aktualizuje, audyt. */
import { afterAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/sesja", () => ({ pobierzSesje: async () => ({ email: "nadzor@test.pl", imie: "Test", rola: "nadzor" }), sesjaWazna: async () => true, wymagajRoli: async () => ({ email: "nadzor@test.pl", imie: "Test", rola: "nadzor" }) }));

const wlaczone = !!process.env.DATABASE_URL && process.env.POMIN_TESTY_BAZY !== "1";
const PRODUCENT = `Test Import ${Date.now()}`;
const ZRODLO = "https://producent.example/karta.pdf";

async function wyslij(csv: string, tryb: "podglad" | "import") {
  const f = new FormData();
  f.set("tryb", tryb);
  f.set("plik", new File([csv], "urzadzenia.csv", { type: "text/csv" }));
  const r0 = new Response(f);
  const body = await r0.arrayBuffer();
  const { POST } = await import("./route");
  const r = await POST(new Request("http://localhost/api/panel/produkty/import", { method: "POST", body, headers: { "content-type": r0.headers.get("content-type")!, "content-length": String(body.byteLength) } }));
  return { status: r.status, j: (await r.json()) as Record<string, unknown> & { nowe: unknown[]; aktualizowane: unknown[]; bledy: { wiersz: number }[] } };
}

describe.runIf(wlaczone)("import urządzeń – baza", () => {
  afterAll(async () => {
    const { db } = await import("@/lib/db");
    const p = await db().produkt.findMany({ where: { producent: { nazwa: PRODUCENT } }, select: { id: true } });
    const ids = p.map((x) => x.id);
    await db().wymaganieKominowe.deleteMany({ where: { produktId: { in: ids } } });
    await db().dokument.deleteMany({ where: { produktId: { in: ids } } });
    await db().produkt.deleteMany({ where: { id: { in: ids } } });
    await db().producent.deleteMany({ where: { nazwa: PRODUCENT } });
  });

  it("podgląd → import → ponowny import aktualizuje zamiast duplikować", async () => {
    const { db } = await import("@/lib/db");
    const csv = [
      "producent;model;kategoria;moc_nominalna_kw;lista_zum;zrodlo_url;karta_techniczna_url;atr:scop35",
      `${PRODUCENT};PC 8;pompa-ciepla-powietrze-woda;7,5;tak;${ZRODLO};${ZRODLO};4,6`,
      `${PRODUCENT};PC 10;pompa-ciepla-powietrze-woda;10;;;;`,
      `${PRODUCENT};Zły;pompa-ciepla-powietrze-woda;abc;;${ZRODLO};;`,
    ].join("\n");
    const podglad = await wyslij(csv, "podglad");
    expect(podglad.status).toBe(200);
    expect(podglad.j.nowe).toHaveLength(1);
    expect(podglad.j.bledy.map((b) => b.wiersz)).toEqual([3, 4]); // PC 10: moc bez źródła; Zły: nie liczba
    expect(await db().produkt.count({ where: { producent: { nazwa: PRODUCENT } } })).toBe(0);

    const imp = await wyslij(csv, "import");
    expect(imp.status).toBe(200);
    expect(imp.j.zapisano).toEqual({ utworzone: 1, zaktualizowane: 0 });
    const p = await db().produkt.findFirstOrThrow({ where: { producent: { nazwa: PRODUCENT } }, include: { dokumenty: true, wymaganiaKominowe: true } });
    expect(p).toMatchObject({ model: "PC 8", status: "DO_WERYFIKACJI", demo: false, listaZum: "TAK", sourceUrl: ZRODLO, ekoprojekt: "NIEZNANE", mocMinKw: null });
    expect(p.mocNominalnaKw?.toNumber()).toBe(7.5);
    expect(p.atrybuty).toMatchObject({ scop35: 4.6 });
    expect(p.dokumenty).toHaveLength(1);
    expect(p.wymaganiaKominowe.length).toBeGreaterThan(0);
    expect(p.wymaganiaKominowe.every((w) => w.wartosc == null)).toBe(true);
    const audyt = await db().logAudytu.findFirst({ where: { akcja: "produkt.import" }, orderBy: { kiedy: "desc" } });
    expect(audyt?.zmiany).toMatchObject({ kto: "nadzor@test.pl", plik: "urzadzenia.csv", wierszeZBledami: [3, 4] });

    // ponownie: ten sam produkt (slug) → aktualizacja; puste pola nie kasują danych, dokument bez duplikatu
    const drugi = await wyslij(["producent;model;kategoria;gwarancja_lata;zrodlo_url;karta_techniczna_url", `${PRODUCENT.toLowerCase()};PC 8;pompa-ciepla-powietrze-woda;5;${ZRODLO};${ZRODLO}`].join("\n"), "import");
    expect(drugi.j.zapisano).toEqual({ utworzone: 0, zaktualizowane: 1 });
    const po = await db().produkt.findFirstOrThrow({ where: { id: p.id }, include: { dokumenty: true } });
    expect(po.gwarancjaLata).toBe(5);
    expect(po.mocNominalnaKw?.toNumber()).toBe(7.5);
    expect(po.dokumenty).toHaveLength(1);
    // eksport kategorii w formacie importu zawiera zaimportowany produkt (bez produktów demo)
    const { GET } = await import("../eksport/route");
    const eksport = await (await GET(new Request("http://localhost/api/panel/produkty/eksport?kategoria=pompa-ciepla-powietrze-woda"))).text();
    expect(eksport).toContain(`${PRODUCENT};PC 8;pompa-ciepla-powietrze-woda;;;7,5;;;;tak;;;5;`);
    const demo = await db().produkt.findFirst({ where: { demo: true, kategoria: { slug: "pompa-ciepla-powietrze-woda" } }, select: { model: true } });
    if (demo) expect(eksport).not.toContain(`;${demo.model};`);
    expect(await db().producent.count({ where: { nazwa: { equals: PRODUCENT, mode: "insensitive" } } })).toBe(1);
  });

  it("szablon kategorii: BOM, średnik, kolumny atr:; strona importu się renderuje", async () => {
    const { GET } = await import("../szablon/route");
    const r = await GET(new Request("http://localhost/api/panel/produkty/szablon?kategoria=kociol-pellet"));
    expect(r.headers.get("content-disposition")).toContain("import-urzadzen-kociol-pellet.csv");
    const bajty = new Uint8Array(await r.arrayBuffer());
    expect([...bajty.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const tekst = new TextDecoder().decode(bajty.slice(3));
    expect(tekst).toMatch(/^producent;model;kategoria;/);
    expect(tekst).toContain("atr:sprawnosc");
    expect((await GET(new Request("http://localhost/api/panel/produkty/szablon?kategoria=nie-ma"))).status).toBe(404);
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { default: Strona } = await import("@/app/(panele)/panel/produkty/import/page");
    const html = renderToStaticMarkup(await Strona());
    expect(html).toContain("Pobierz szablon CSV");
    expect(html).toContain("Podgląd (bez zapisu)");
    expect(html).toContain("atr:scop35");
  });

  it("plik bez wymaganych kolumn = 422", async () => {
    const r = await wyslij("producent;model\nA;B", "podglad");
    expect(r.status).toBe(422);
  });
});
