/**
 * Reklamy (15g) na prawdziwej bazie: wyświetlanie tylko po akceptacji i przy włączonym module, limit wyświetleń,
 * pomiar tylko po zgodzie cookies, przekierowanie kliknięcia tylko na zapisany link, faktura za kampanię (cena do ustalenia = brak).
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { polaczTestowo, zachowajKonfiguracje } from "@/lib/testy/baza";
import { KLUCZ_REKLAM } from "@/lib/moduly/flagi";
import { domyslneFaktur } from "@/lib/portfel/ustawienia";
import { dzienLicznika, raportKampanii, reklamaDlaSlotu, utworzFaktureKampanii, zliczZdarzenie } from "./baza";

vi.mock("server-only", () => ({}));

const p = await polaczTestowo();
const kampanie: string[] = [];
const pliki: string[] = [];
let przywroc: (() => Promise<void>) | null = null;
// Kwoty w testach to dowolne liczby groszy – nie są cenami kampanii.
const FAKTURY = { ...domyslneFaktur, stawkaVatProc: 23, sprzedawca: { nazwa: "Sprzedawca testowy", nip: "5260250274", adres: "Testowa 1", rachunek: "" } };
const SLOT = "poradnik-wyroznienie";
const KAT = `test-${randomUUID().slice(0, 8)}`; // unikalny kontekst – kampanie innych testów/danych go nie dotyczą

const modul = (wlaczony: boolean) => p!.konfiguracja.upsert({ where: { klucz: KLUCZ_REKLAM }, update: { wartosc: { wlaczony } }, create: { klucz: KLUCZ_REKLAM, wartosc: { wlaczony } } });

async function kampania(z: Record<string, unknown> = {}) {
  const plik = await p!.plik.create({ data: { rodzaj: "kreacja", nazwa: "k.png", typ: "image/png", rozmiar: 1, sha256: "x", klucz: `test-${randomUUID()}`, status: "ZIELONY" } });
  pliki.push(plik.id);
  const k = await p!.kampaniaReklamowa.create({
    data: {
      nazwa: "Kampania testowa", reklamodawca: "Reklamodawca", slot: SLOT, kategorie: [KAT], wojewodztwa: [], od: new Date(Date.now() - 86_400_000), do: new Date(Date.now() + 86_400_000),
      tytul: "Tytuł", link: "https://example.com/oferta", kreacjaPlikId: plik.id, status: "ZAAKCEPTOWANA", utworzyl: "test", ...z,
    },
  });
  kampanie.push(k.id);
  return k;
}

beforeAll(async () => { if (p) przywroc = await zachowajKonfiguracje(p, KLUCZ_REKLAM); });
afterAll(async () => {
  if (!p) return;
  const f = await p.faktura.findMany({ where: { kampaniaId: { in: kampanie } }, select: { id: true } });
  await p.logAudytu.deleteMany({ where: { obiektId: { in: f.map((x) => x.id) } } });
  await p.faktura.deleteMany({ where: { kampaniaId: { in: kampanie } } });
  await p.kampaniaReklamowa.deleteMany({ where: { id: { in: kampanie } } });
  await p.plik.deleteMany({ where: { id: { in: pliki } } });
  await przywroc?.();
  await p.$disconnect();
});

describe.skipIf(!p)("reklamy – baza", () => {
  it("moduł wyłączony = slot pusty; włączony = zaakceptowana kampania z oznaczeniem", async () => {
    const k = await kampania();
    await modul(false);
    expect(await reklamaDlaSlotu(p!, SLOT, { kategoria: KAT })).toBeNull();
    await modul(true);
    expect(await reklamaDlaSlotu(p!, SLOT, { kategoria: KAT })).toMatchObject({ id: k.id, oznaczenie: "Partner" });
    expect(await reklamaDlaSlotu(p!, SLOT, { kategoria: "inna-kategoria" })).toBeNull();
    await p!.kampaniaReklamowa.update({ where: { id: k.id }, data: { status: "WSTRZYMANA" } });
  });

  it("niezaakceptowana kampania albo kreacja niesprawdzona – niewidoczna", async () => {
    await modul(true);
    const a = await kampania({ status: "DO_AKCEPTACJI" });
    expect(await reklamaDlaSlotu(p!, SLOT, { kategoria: KAT })).toBeNull();
    await p!.kampaniaReklamowa.update({ where: { id: a.id }, data: { status: "ZAKONCZONA" } });
    const b = await kampania();
    await p!.plik.update({ where: { id: b.kreacjaPlikId! }, data: { status: "ZOLTY" } });
    expect(await reklamaDlaSlotu(p!, SLOT, { kategoria: KAT })).toBeNull();
    await p!.kampaniaReklamowa.update({ where: { id: b.id }, data: { status: "ZAKONCZONA" } });
  });

  it("limit wyświetleń: po osiągnięciu kampania znika; liczniki dzienne", async () => {
    await modul(true);
    const k = await kampania({ limitWyswietlen: 2 });
    await zliczZdarzenie(p!, k.id, "wyswietlenie");
    expect(await reklamaDlaSlotu(p!, SLOT, { kategoria: KAT })).not.toBeNull();
    await zliczZdarzenie(p!, k.id, "wyswietlenie");
    await zliczZdarzenie(p!, k.id, "klikniecie");
    expect(await reklamaDlaSlotu(p!, SLOT, { kategoria: KAT })).toBeNull();
    const r = await raportKampanii(p!, k.id);
    expect(r.suma).toEqual({ wyswietlenia: 2, klikniecia: 1 });
    expect(r.dni[0].dzien).toEqual(dzienLicznika(new Date()));
    await p!.kampaniaReklamowa.update({ where: { id: k.id }, data: { status: "ZAKONCZONA" } });
  });

  it("kliknięcie i wyświetlenie: liczone tylko po zgodzie statystycznej; przekierowanie tylko na zapisany link", async () => {
    await modul(true);
    const k = await kampania();
    const { GET } = await import("@/app/api/reklamy/klik/[id]/route");
    const { POST } = await import("@/app/api/reklamy/wyswietlenie/route");
    const klik = (cookie?: string, site: string | null = "same-origin") => GET(new Request(`http://localhost/api/reklamy/klik/${k.id}?u=https://zly.example`, { headers: { ...(site ? { "sec-fetch-site": site } : {}), ...(cookie ? { cookie } : {}) } }), { params: Promise.resolve({ id: k.id }) });
    const bez = await klik();
    expect(bez.status).toBe(303);
    expect(bez.headers.get("location")).toBe("https://example.com/oferta");
    expect((await raportKampanii(p!, k.id)).suma.klikniecia).toBe(0);
    await klik("pcm_cookies=v1.s0.m1");
    expect((await raportKampanii(p!, k.id)).suma.klikniecia).toBe(0);
    await klik("pcm_cookies=v1.s1.m0");
    expect((await raportKampanii(p!, k.id)).suma.klikniecia).toBe(1);
    // Spoza naszej strony albo bez nagłówka Sec-Fetch-Site: przekierowanie bez zliczenia.
    expect((await klik("pcm_cookies=v1.s1.m0", "cross-site")).status).toBe(303);
    await klik("pcm_cookies=v1.s1.m0", null);
    expect((await raportKampanii(p!, k.id)).suma.klikniecia).toBe(1);

    const wysw = (cookie?: string, site: string | null = "same-origin") => POST(new Request("http://localhost/api/reklamy/wyswietlenie", { method: "POST", body: JSON.stringify({ kampaniaId: k.id }), headers: { ...(site ? { "sec-fetch-site": site } : {}), ...(cookie ? { cookie } : {}) } }));
    await wysw();
    expect((await raportKampanii(p!, k.id)).suma.wyswietlenia).toBe(0);
    expect((await wysw("pcm_cookies=v1.s1.m0", "cross-site")).status).toBe(204);
    expect((await wysw("pcm_cookies=v1.s1.m0", null)).status).toBe(204);
    expect((await raportKampanii(p!, k.id)).suma.wyswietlenia).toBe(0);
    await wysw("pcm_cookies=v1.s1.m0");
    expect((await raportKampanii(p!, k.id)).suma.wyswietlenia).toBe(1);

    await p!.kampaniaReklamowa.update({ where: { id: k.id }, data: { status: "WSTRZYMANA" } });
    const poWstrzymaniu = await klik("pcm_cookies=v1.s1.m0");
    expect(poWstrzymaniu.headers.get("location")).toBe("http://localhost/");
  });

  it("faktura za kampanię: cena do ustalenia = brak faktury; z ceną – jedna faktura robocza", async () => {
    const bezCeny = await kampania({ status: "ZAKONCZONA", reklamodawcaNip: "5260250274" });
    expect(await utworzFaktureKampanii(p!, bezCeny.id, FAKTURY, "test")).toEqual({ ok: false, blad: "Cena kampanii: do ustalenia – faktura niedostępna." });
    expect(await utworzFaktureKampanii(p!, bezCeny.id, domyslneFaktur, "test")).toMatchObject({ ok: false, blad: expect.stringMatching(/VAT/) });
    const zCena = await kampania({ status: "ZAKONCZONA", reklamodawcaNip: "5260250274", cenaGrosze: 12300 });
    const a = await utworzFaktureKampanii(p!, zCena.id, FAKTURY, "test");
    const b = await utworzFaktureKampanii(p!, zCena.id, FAKTURY, "test");
    expect(a.ok && b.ok && a.id === b.id).toBe(true);
    const f = await p!.faktura.findUniqueOrThrow({ where: { id: (a as { id: string }).id } });
    expect(f).toMatchObject({ rodzaj: "reklama", kampaniaId: zCena.id, bruttoGrosze: 12300, nettoGrosze: 10000, vatGrosze: 2300, status: "ROBOCZA", numer: null });
    const bezNip = await kampania({ status: "ZAKONCZONA", cenaGrosze: 100 });
    expect((await utworzFaktureKampanii(p!, bezNip.id, FAKTURY, "test")).ok).toBe(false);
  });
});

describe.skipIf(!p)("reklamy w e-mailu i PDF – baza (sloty email-sekcja, pdf-sekcja)", async () => {
  const { reklamaDoEmaila, reklamaDoPdf } = await import("./kanaly");
  async function kampania(slot: string, status: "DO_AKCEPTACJI" | "ZAAKCEPTOWANA") {
    const plik = await p!.plik.create({ data: { rodzaj: "kreacja", nazwa: "k.png", typ: "image/png", rozmiar: 1, sha256: "x", klucz: `test-${randomUUID()}`, status: "ZIELONY" } });
    pliki.push(plik.id);
    const tytul = `Kanał ${randomUUID().slice(0, 6)}`;
    const k = await p!.kampaniaReklamowa.create({
      data: { nazwa: "Kampania kanałów", reklamodawca: "Reklamodawca", slot, kategorie: [KAT], wojewodztwa: [], od: new Date(Date.now() - 86_400_000), do: new Date(Date.now() + 86_400_000), tytul, link: "https://example.com/o", kreacjaPlikId: plik.id, status, utworzyl: "test" },
    });
    kampanie.push(k.id);
    return { ...k, tytul };
  }

  it("tylko zaakceptowana kampania trafia do e-maila; moduł wyłączony = brak sekcji", async () => {
    const zgloszona = await kampania("email-sekcja", "DO_AKCEPTACJI");
    await p!.konfiguracja.upsert({ where: { klucz: KLUCZ_REKLAM }, update: { wartosc: { wlaczony: true } }, create: { klucz: KLUCZ_REKLAM, wartosc: { wlaczony: true } } });
    expect((await reklamaDoEmaila({ kategoria: KAT })) ?? "").not.toContain(zgloszona.tytul);
    const ok = await kampania("email-sekcja", "ZAAKCEPTOWANA");
    const s = await reklamaDoEmaila({ kategoria: KAT });
    expect(s).toContain(ok.tytul);
    expect(s).toContain(`/api/reklamy/klik/${ok.id}`);
    await p!.konfiguracja.update({ where: { klucz: KLUCZ_REKLAM }, data: { wartosc: { wlaczony: false } } });
    expect(await reklamaDoEmaila({ kategoria: KAT })).toBeNull();
  });

  it("PDF: zaakceptowana kampania slotu pdf-sekcja (kreacja niedostępna na dysku = sam tekst)", async () => {
    await p!.konfiguracja.upsert({ where: { klucz: KLUCZ_REKLAM }, update: { wartosc: { wlaczony: true } }, create: { klucz: KLUCZ_REKLAM, wartosc: { wlaczony: true } } });
    const k = await kampania("pdf-sekcja", "ZAAKCEPTOWANA");
    const r = await reklamaDoPdf({ kategoria: KAT });
    expect(r).toMatchObject({ tytul: k.tytul, oznaczenie: "Reklama", obraz: null });
  });
});
