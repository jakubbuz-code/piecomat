/**
 * Etap 15 na prawdziwej bazie: blokada płatności bez zatwierdzenia, zamówienie i płatność (atrapa w trybie testowym),
 * webhook podpisany i idempotentny, zaliczka + dopłata, współbieżność wpłat i zwrotów, niezmienialność księgi,
 * zmiana konfiguracji przed i po wpłacie, odstąpienie 14 dni, zamówienie do hurtowni e-mailem, zdarzenia CRM.
 * Uruchamiane przy DATABASE_URL (POMIN_TESTY_BAZY=1 pomija). Test sprząta po sobie.
 */
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const wlaczone = !!process.env.DATABASE_URL && process.env.POMIN_TESTY_BAZY !== "1";
const SEKRET = "sekret-webhooka-testowy-0123456789abcdef";

describe.runIf(wlaczone)("sprzedaż zestawów – przepływ na bazie", async () => {
  vi.stubEnv("PLATNOSCI_TRYB", "test");
  vi.stubEnv("PLATNOSCI_WEBHOOK_SEKRET", SEKRET);
  vi.stubEnv("DEMO_MODE", "");
  const { db } = await import("@/lib/db");
  const sprzedaz = await import("./serwer");
  (await import("@/lib/centralka/baza")).ustawPomostoweTestowo({ ...(await import("@/lib/centralka/pomostowe")).domyslnePomostowe, wlaczony: false });
  const { zaksiegujZwrot, saldoZamowienia, BladSprzedazy } = await import("./ksiega");
  const { weryfikujKonfiguracje } = await import("@/lib/zapytania/obsluga");
  const { podpisanePowiadomienie } = await import("./operator");
  const { KLUCZ_SPRZEDAZY } = await import("./ustawienia");
  const { odebraneZdarzeniaCrmMock } = await import("@/lib/leady/kanaly");
  const webhook = await import("@/app/api/platnosci/webhook/route");

  const id = randomUUID().slice(0, 8);
  const sesja = { email: `nadzor-${id}@test.invalid`, imie: "Nadzór", rola: "nadzor" as const };
  const ustawieniaPrzed = await db().konfiguracja.findUnique({ where: { klucz: KLUCZ_SPRZEDAZY } });
  const kat = await db().kategoria.create({ data: { slug: `test-sprzedaz-${id}`, nazwa: `Test sprzedaż ${id}` } });
  const prod = await db().producent.create({ data: { nazwa: `Producent test ${id}` } });
  const produkt = await db().produkt.create({ data: { slug: `test-kociol-${id}`, model: "Kocioł testowy", producentId: prod.id, kategoriaId: kat.id } });
  await db().cena.create({ data: { produktId: produkt.id, sprzedazBrutto: "12345.67", zrodlo: "reczna", obowiazujeOd: new Date("2026-01-01T00:00:00Z") } });
  const inst = await db().instalator.create({ data: { nazwa: `Test sprzedaż ${id}`, nip: `TS${id}`, aktywny: true, statusKonta: "AKTYWNY" } });
  const hurtownia = await db().hurtownia.create({ data: { nazwa: `Hurtownia test ${id}`, email: `zamowienia-${id}@hurtownia.invalid` } });
  const bom = [
    { nazwa: "Kocioł testowy", ilosc: 2, jednostka: "szt.", rodzaj: "urzadzenie", slug: produkt.slug, cena: 12345.67 },
    { nazwa: "Montaż", ilosc: 1, jednostka: "kpl.", rodzaj: "montaz", cena: 1000 },
  ];
  const KWOTA = 2_469_134; // 2 × 12 345,67 zł
  const zapytania: string[] = [];
  let nr = 0;
  async function noweZapytanie(konfiguracja: "NIEZWERYFIKOWANA" | "ZATWIERDZONA" = "ZATWIERDZONA") {
    const z = await db().zapytanie.create({
      data: {
        numer: `PCM-TS-${id.toUpperCase()}-${++nr}`, status: "PRZYJETE", imie: "Klient", telefon: "500000000", email: `klient-${id}-${nr}@test.invalid`,
        kodPocztowy: "00-001", daneDomu: {}, bom, instalatorId: inst.id, przyjeto: new Date(), konfiguracjaStatus: konfiguracja,
      },
    });
    zapytania.push(z.id);
    return z;
  }
  const dostawa = { odbiorca: "Jan Testowy", ulica: "Testowa 1", kodPocztowy: "00-001", miejscowosc: "Testowo", telefon: "500000000", konsument: true, regulamin: "tak" as const };
  const start = (zid: string, rodzaj: "CALOSC" | "ZALICZKA" | "DOPLATA", d: typeof dostawa | null = dostawa) =>
    sprzedaz.rozpocznijPlatnosc(zid, { rodzaj, dostawa: d, ip: "203.0.113.5", adresPowrotu: "/strefa-klienta/x/platnosc" });
  const platnoscZAdresu = (adres: string) => new URL(adres, "http://x").searchParams.get("p")!;

  afterAll(async () => {
    const zam = await db().zamowienieKlienta.findMany({ where: { zapytanieId: { in: zapytania } }, select: { id: true } });
    const zamIds = zam.map((z) => z.id);
    const zh = await db().zamowienieHurtowni.findMany({ where: { OR: [{ zapytanieId: { in: zapytania } }, { hurtowniaId: hurtownia.id }] }, select: { id: true } });
    await db().zdarzenieCrm.deleteMany({ where: { zamowienieId: { in: zamIds } } });
    await db().$transaction(async (tx) => {
      await tx.$executeRawUnsafe(`ALTER TABLE "WpisSprzedazy" DISABLE TRIGGER "WpisSprzedazy_niezmienialny"`);
      await tx.wpisSprzedazy.deleteMany({ where: { zamowienieId: { in: zamIds } } });
      await tx.$executeRawUnsafe(`ALTER TABLE "WpisSprzedazy" ENABLE TRIGGER "WpisSprzedazy_niezmienialny"`);
    });
    await db().wplataDoWyjasnienia.deleteMany({ where: { zamowienieId: { in: zamIds } } });
    await db().platnoscKlienta.deleteMany({ where: { zamowienieId: { in: zamIds } } });
    await db().zamowienieHurtowni.deleteMany({ where: { id: { in: zh.map((x) => x.id) } } });
    await db().zamowienieKlienta.deleteMany({ where: { id: { in: zamIds } } });
    await db().logAudytu.deleteMany({ where: { obiektId: { in: [...zapytania, ...zamIds, ...zh.map((x) => x.id), KLUCZ_SPRZEDAZY] } } });
    await db().logAudytu.deleteMany({ where: { obiekt: "PlatnoscKlienta", zmiany: { path: ["kto"], string_starts_with: "operator:" }, kiedy: { gte: new Date(Date.now() - 3_600_000) } } });
    await db().wiadomoscEmail.deleteMany({ where: { OR: [{ zapytanieId: { in: zapytania } }, { do: hurtownia.email! }] } });
    await db().zapytanie.deleteMany({ where: { id: { in: zapytania } } });
    await db().cena.deleteMany({ where: { produktId: produkt.id } });
    await db().produkt.delete({ where: { id: produkt.id } });
    await db().producent.delete({ where: { id: prod.id } });
    await db().kategoria.delete({ where: { id: kat.id } });
    await db().hurtownia.delete({ where: { id: hurtownia.id } });
    await db().instalator.delete({ where: { id: inst.id } });
    if (ustawieniaPrzed) await db().konfiguracja.upsert({ where: { klucz: KLUCZ_SPRZEDAZY }, update: { wartosc: ustawieniaPrzed.wartosc as object }, create: { klucz: KLUCZ_SPRZEDAZY, wartosc: ustawieniaPrzed.wartosc as object } });
    else await db().konfiguracja.deleteMany({ where: { klucz: KLUCZ_SPRZEDAZY } });
    vi.unstubAllEnvs();
  });

  it("brak zatwierdzenia = brak zamówienia i płatności", async () => {
    const z = await noweZapytanie("NIEZWERYFIKOWANA");
    const w = await start(z.id, "CALOSC");
    expect(w.ok).toBe(false);
    expect(!w.ok && w.blad).toMatch(/zatwierdzeniu konfiguracji/);
    expect(await db().zamowienieKlienta.count({ where: { zapytanieId: z.id } })).toBe(0);
    // Oględziny też blokują.
    await weryfikujKonfiguracje(inst.id, z.numer, "OGLEDZINY", "", "inst@test.invalid");
    expect((await start(z.id, "CALOSC")).ok).toBe(false);
  });

  it("brak trybu testowego = brak operatora i brak płatności", async () => {
    const z = await noweZapytanie();
    vi.stubEnv("PLATNOSCI_TRYB", "");
    try {
      const w = await start(z.id, "CALOSC");
      expect(!w.ok && w.blad).toMatch(/operator płatności do ustalenia/);
    } finally {
      vi.stubEnv("PLATNOSCI_TRYB", "test");
    }
  });

  it("całość: zamówienie, płatność, równoległe powiadomienia → jedna wpłata, status opłacone, zdarzenie CRM", async () => {
    const z = await noweZapytanie();
    const w = await start(z.id, "CALOSC");
    expect(w.ok).toBe(true);
    const pid = platnoscZAdresu(w.ok ? w.adres : "");
    const zam = await db().zamowienieKlienta.findUniqueOrThrow({ where: { zapytanieId: z.id }, include: { pozycje: true } });
    expect(zam.kwotaBruttoGrosze).toBe(KWOTA);
    expect(zam.pozycje).toHaveLength(1); // montaż poza sprzedażą
    expect(zam.konsument).toBe(true);
    expect(zam.regulaminWersja).toBeGreaterThanOrEqual(0);
    const zd = { id: `ev-${pid}`, typ: "platnosc.oplacona" as const, platnoscId: pid, kwotaGrosze: KWOTA, zewnetrzneId: null };
    const wyniki = await Promise.all(Array.from({ length: 5 }, () => sprzedaz.przyjmijPowiadomienie(zd, "operator:test")));
    expect(wyniki.every((x) => x.ok)).toBe(true);
    expect(wyniki.filter((x) => x.ok && x.nowy)).toHaveLength(1);
    expect(await db().wpisSprzedazy.count({ where: { zamowienieId: zam.id } })).toBe(1);
    expect(await saldoZamowienia(db(), zam.id)).toBe(KWOTA);
    expect((await db().zamowienieKlienta.findUniqueOrThrow({ where: { id: zam.id } })).status).toBe("OPLACONE");
    const crm = await db().zdarzenieCrm.findMany({ where: { zamowienieId: zam.id } });
    expect(crm.some((e) => e.rodzaj === "zamowienie.platnosc" && e.status === "DOSTARCZONE")).toBe(true);
    expect(odebraneZdarzeniaCrmMock.some((e) => e.zdarzenie.zamowienie?.numer === zam.numer)).toBe(true);
    // Brak kolejnej płatności dla opłaconego zamówienia.
    expect((await start(z.id, "CALOSC", null)).ok).toBe(false);
  });

  it("webhook: podpis wymagany, kwota musi się zgadzać, powtórzenie idempotentne", async () => {
    const z = await noweZapytanie();
    const w = await start(z.id, "CALOSC");
    const pid = platnoscZAdresu(w.ok ? w.adres : "");
    const zd = { id: `wh-${pid}`, typ: "platnosc.oplacona" as const, platnoscId: pid, kwotaGrosze: KWOTA, zewnetrzneId: `op-${pid}` };
    const wyslij = (body: string, podpis: string | null) => webhook.POST(new Request("http://x/api/platnosci/webhook", { method: "POST", body, headers: podpis ? { "x-piecomat-signature": podpis } : {} }));
    const dobry = podpisanePowiadomienie(SEKRET, zd);
    expect((await wyslij(dobry.body, null)).status).toBe(401);
    expect((await wyslij(dobry.body, podpisanePowiadomienie("zly-sekret-0123456789", zd).podpis)).status).toBe(401);
    const zlaKwota = podpisanePowiadomienie(SEKRET, { ...zd, kwotaGrosze: KWOTA - 1 });
    expect((await wyslij(zlaKwota.body, zlaKwota.podpis)).status).toBe(409);
    const r1 = await wyslij(dobry.body, dobry.podpis);
    expect(r1.status).toBe(200);
    expect(await r1.json()).toEqual({ ok: true, nowe: true });
    const r2 = await wyslij(dobry.body, dobry.podpis);
    expect(await r2.json()).toEqual({ ok: true, nowe: false });
    const zam = await db().zamowienieKlienta.findUniqueOrThrow({ where: { zapytanieId: z.id } });
    expect(await saldoZamowienia(db(), zam.id)).toBe(KWOTA);
    expect((await db().platnoscKlienta.findUniqueOrThrow({ where: { id: pid } })).zewnetrzneId).toBe(`op-${pid}`);
    // Nieznana płatność → 404.
    const obca = podpisanePowiadomienie(SEKRET, { ...zd, platnoscId: "nie-ma-takiej" });
    expect((await wyslij(obca.body, obca.podpis)).status).toBe(404);
    // Limit w bajtach (UTF-8), nie znakach: 9000 × „ż” = 9000 znaków, ale 18 000 B > 16 384 B.
    expect((await wyslij(JSON.stringify({ x: "ż".repeat(9000) }), dobry.podpis)).status).toBe(413);
    // Deklarowana długość ponad limit – odrzucenie bez czytania treści.
    const duzy = await webhook.POST(new Request("http://x/api/platnosci/webhook", { method: "POST", body: dobry.body, headers: { "x-piecomat-signature": dobry.podpis, "content-length": "999999" } }));
    expect(duzy.status).toBe(413);
  });

  it("webhook: wpłata dla anulowanej płatności – 200 z flagą, zapis do wyjaśnienia, bez księgowania", async () => {
    const z = await noweZapytanie();
    const w = await start(z.id, "CALOSC");
    const pid = platnoscZAdresu(w.ok ? w.adres : "");
    expect((await sprzedaz.anulujPlatnoscZeStrefy(z.id, pid)).ok).toBe(true);
    const zd = { id: `wh-anul-${pid}`, typ: "platnosc.oplacona" as const, platnoscId: pid, kwotaGrosze: KWOTA, zewnetrzneId: `op-anul-${pid}` };
    const p = podpisanePowiadomienie(SEKRET, zd);
    const wyslij = () => webhook.POST(new Request("http://x/api/platnosci/webhook", { method: "POST", body: p.body, headers: { "x-piecomat-signature": p.podpis } }));
    const r1 = await wyslij();
    expect(r1.status).toBe(200);
    expect(await r1.json()).toEqual({ ok: true, nowe: true, doWyjasnienia: true });
    const r2 = await wyslij();
    expect(await r2.json()).toEqual({ ok: true, nowe: false, doWyjasnienia: true });
    const zam = await db().zamowienieKlienta.findUniqueOrThrow({ where: { zapytanieId: z.id } });
    expect(await saldoZamowienia(db(), zam.id)).toBe(0);
    const dw = await db().wplataDoWyjasnienia.findMany({ where: { platnoscId: pid } });
    expect(dw).toHaveLength(1);
    expect(dw[0]).toMatchObject({ status: "DO_WYJASNIENIA", kwotaGrosze: KWOTA, zamowienieId: zam.id });
    expect((await sprzedaz.rozpatrzWplateDoWyjasnienia(dw[0].id, "ZWROCONA", sesja)).ok).toBe(true);
    expect((await sprzedaz.rozpatrzWplateDoWyjasnienia(dw[0].id, "WYJASNIONA", sesja)).ok).toBe(false);
  });

  it("zaliczka (parametr z panelu) i dopłata; konfiguracji nie można zmienić po wpłacie", async () => {
    await sprzedaz.zapiszUstawieniaSprzedazy({ zaliczkaGrosze: 50_000 }, sesja);
    const z = await noweZapytanie();
    const w = await start(z.id, "ZALICZKA");
    const pid = platnoscZAdresu(w.ok ? w.adres : "");
    expect((await sprzedaz.zaplacTestowo(z.id, pid)).ok).toBe(true);
    const zam = await db().zamowienieKlienta.findUniqueOrThrow({ where: { zapytanieId: z.id } });
    expect(zam.status).toBe("ZALICZKA_OPLACONA");
    expect(await saldoZamowienia(db(), zam.id)).toBe(50_000);
    // Po wpłacie instalator nie zmieni już konfiguracji.
    const zm = await weryfikujKonfiguracje(inst.id, z.numer, "OGLEDZINY", "", "inst@test.invalid");
    expect(!zm.ok && zm.blad).toMatch(/wpłacił/);
    // Zaliczki nie można zapłacić drugi raz – tylko dopłata reszty.
    expect((await start(z.id, "ZALICZKA", null)).ok).toBe(false);
    const d = await start(z.id, "DOPLATA", null);
    const pid2 = platnoscZAdresu(d.ok ? d.adres : "");
    expect((await db().platnoscKlienta.findUniqueOrThrow({ where: { id: pid2 } })).kwotaGrosze).toBe(KWOTA - 50_000);
    expect((await sprzedaz.zaplacTestowo(z.id, pid2)).ok).toBe(true);
    expect((await db().zamowienieKlienta.findUniqueOrThrow({ where: { id: zam.id } })).status).toBe("OPLACONE");
    await sprzedaz.zapiszUstawieniaSprzedazy({ zaliczkaGrosze: null }, sesja);
  });

  it("zmiana konfiguracji przed wpłatą anuluje oczekującą płatność – późniejsze powiadomienie odrzucone", async () => {
    const z = await noweZapytanie();
    const w = await start(z.id, "CALOSC");
    const pid = platnoscZAdresu(w.ok ? w.adres : "");
    const zm = await weryfikujKonfiguracje(inst.id, z.numer, "POPRAWIONA", "", "inst@test.invalid", { ilosci: [1, null], dodaj: [] });
    expect(zm.ok).toBe(true);
    expect((await db().platnoscKlienta.findUniqueOrThrow({ where: { id: pid } })).status).toBe("ANULOWANA");
    expect((await db().zamowienieKlienta.findUniqueOrThrow({ where: { zapytanieId: z.id } })).status).toBe("ANULOWANE");
    const r = await sprzedaz.przyjmijPowiadomienie({ id: "x", typ: "platnosc.oplacona", platnoscId: pid, kwotaGrosze: KWOTA, zewnetrzneId: null }, "operator:test");
    // Wpłata dla anulowanej płatności nie jest księgowana – trafia do wyjaśnienia / zwrotu.
    expect(r).toMatchObject({ ok: true, doWyjasnienia: true });
    expect(await saldoZamowienia(db(), (await db().zamowienieKlienta.findUniqueOrThrow({ where: { zapytanieId: z.id } })).id)).toBe(0);
    // Historia zmian konfiguracji: kto, co (BOM przed i po).
    const log = await db().logAudytu.findFirst({ where: { akcja: "zapytanie.konfiguracja", obiektId: z.id }, orderBy: { kiedy: "desc" } });
    expect((log?.zmiany as { uwagi: string }).uwagi).toMatch(/Kocioł testowy: 2 → 1/);
    // Ponowne przygotowanie zamówienia po poprawce: nowa kwota z poprawionego BOM.
    const w2 = await start(z.id, "CALOSC");
    expect(w2.ok).toBe(true);
    expect((await db().zamowienieKlienta.findUniqueOrThrow({ where: { zapytanieId: z.id } })).kwotaBruttoGrosze).toBe(1_234_567);
  });

  it("zwroty: równoległe zwroty nie przekroczą wpłat, ten sam klucz nie dubluje; księga niezmienialna", async () => {
    const z = await noweZapytanie();
    const w = await start(z.id, "CALOSC");
    await sprzedaz.zaplacTestowo(z.id, platnoscZAdresu(w.ok ? w.adres : ""));
    const zam = await db().zamowienieKlienta.findUniqueOrThrow({ where: { zapytanieId: z.id } });
    expect((await sprzedaz.zwrotPanel(zam.id, { kwotaGrosze: KWOTA + 1, uzasadnienie: "za dużo", klucz: randomUUID() }, sesja)).ok).toBe(false);
    const klucz = randomUUID();
    const tenSam = await Promise.all(Array.from({ length: 4 }, () => sprzedaz.zwrotPanel(zam.id, { kwotaGrosze: 100_000, uzasadnienie: "częściowy zwrot", klucz }, sesja)));
    expect(tenSam.every((x) => x.ok)).toBe(true);
    expect(await saldoZamowienia(db(), zam.id)).toBe(KWOTA - 100_000);
    // 10 równoległych zwrotów po 300 000 gr z różnymi kluczami: zmieści się najwyżej floor(2 369 134 / 300 000) = 7.
    const rozne = await Promise.all(Array.from({ length: 10 }, () => sprzedaz.zwrotPanel(zam.id, { kwotaGrosze: 300_000, uzasadnienie: "zwrot równoległy", klucz: randomUUID() }, sesja)));
    expect(rozne.filter((x) => x.ok)).toHaveLength(7);
    const saldo = await saldoZamowienia(db(), zam.id);
    expect(saldo).toBe(KWOTA - 100_000 - 7 * 300_000);
    expect(saldo).toBeGreaterThanOrEqual(0);
    const wpis = await db().wpisSprzedazy.findFirstOrThrow({ where: { zamowienieId: zam.id } });
    await expect(db().wpisSprzedazy.update({ where: { id: wpis.id }, data: { kwotaGrosze: 1 } })).rejects.toThrow();
    await expect(db().wpisSprzedazy.delete({ where: { id: wpis.id } })).rejects.toThrow();
    // Ten sam klucz z inną kwotą = konflikt.
    await expect(db().$transaction((tx) => zaksiegujZwrot(tx, { zamowienieId: zam.id, kwotaGrosze: 1, klucz, uzasadnienie: "inna kwota", kto: "t" }))).rejects.toBeInstanceOf(BladSprzedazy);
    // Anulowanie dopiero po pełnym zwrocie.
    expect((await sprzedaz.zmienStatusPanel(zam.id, "ANULOWANE", sesja, "")).ok).toBe(false);
    await sprzedaz.zwrotPanel(zam.id, { kwotaGrosze: saldo, uzasadnienie: "reszta", klucz: randomUUID() }, sesja);
    expect((await sprzedaz.zmienStatusPanel(zam.id, "ANULOWANE", sesja, "rezygnacja")).ok).toBe(true);
  });

  it("zamówienie do hurtowni e-mailem z adresem klienta, statusy, odstąpienie 14 dni", async () => {
    const z = await noweZapytanie();
    const w = await start(z.id, "CALOSC");
    await sprzedaz.zaplacTestowo(z.id, platnoscZAdresu(w.ok ? w.adres : ""));
    const zam = await db().zamowienieKlienta.findUniqueOrThrow({ where: { zapytanieId: z.id } });
    // Wpłata testowa (atrapa operatora) poza trybem demo – towaru w hurtowni nie zamawiamy.
    const testowa = await sprzedaz.zamowWHurtowni(zam.id, hurtownia.id, sesja);
    expect(testowa.ok).toBe(false);
    expect(!testowa.ok && testowa.blad).toMatch(/płatnością testową/);
    expect(await db().zamowienieHurtowni.count({ where: { zamowienieKlientaId: zam.id } })).toBe(0);
    vi.stubEnv("DEMO_MODE", "true");
    // Bez ceny zakupu w tej hurtowni zamówienie zostaje szkicem (do weryfikacji).
    const bezCeny = await sprzedaz.zamowWHurtowni(zam.id, hurtownia.id, sesja);
    expect(bezCeny.ok && bezCeny.komunikat).toMatch(/nie można go wysłać/);
    expect((await db().zamowienieKlienta.findUniqueOrThrow({ where: { id: zam.id } })).status).toBe("OPLACONE");
    await db().zamowienieHurtowni.updateMany({ where: { zamowienieKlientaId: zam.id }, data: { status: "ANULOWANE" } });
    await db().cena.create({ data: { produktId: produkt.id, zakupNetto: "8000.00", zrodlo: "hurtownia:test", hurtowniaId: hurtownia.id, obowiazujeOd: new Date("2026-01-01T00:00:00Z") } });
    const zh = await sprzedaz.zamowWHurtowni(zam.id, hurtownia.id, sesja);
    expect(zh.ok).toBe(true);
    const zhd = await db().zamowienieHurtowni.findUniqueOrThrow({ where: { id: zh.ok ? zh.hurtowniaZamowienieId : "" } });
    expect(zhd.status).toBe("WYSLANE");
    expect((zhd.adresDostawy as { miejscowosc: string }).miejscowosc).toBe("Testowo");
    const mail = await db().wiadomoscEmail.findFirst({ where: { do: hurtownia.email!, temat: { contains: zhd.numer } } });
    expect(mail?.tresc).toMatch(/Dostawa bezpośrednio do klienta/);
    // E-mail z adresem dostawy klienta powiązany z zapytaniem (anonimizacja i eksport RODO).
    expect(mail?.zapytanieId).toBe(z.id);
    vi.stubEnv("DEMO_MODE", "");
    expect((await db().zamowienieKlienta.findUniqueOrThrow({ where: { id: zam.id } })).status).toBe("ZAMOWIONE");
    expect((await sprzedaz.zmienStatusPanel(zam.id, "WYSLANE", sesja, "kurier")).ok).toBe(true);
    expect((await sprzedaz.zmienStatusPanel(zam.id, "DOSTARCZONE", sesja, "")).ok).toBe(true);
    const dostarczone = await db().zamowienieKlienta.findUniqueOrThrow({ where: { id: zam.id }, include: { pozycje: true, zamowieniaHurtowni: { include: { pozycje: true } } } });
    expect(dostarczone.dostarczono).not.toBeNull();
    // Raport marży: koszt z zamówienia w hurtowni (2 × 8000), sprzedaż netto do weryfikacji (cena z panelu bez VAT).
    const m = sprzedaz.marzaZamowienia(dostarczone);
    expect(m.zakupNetto).toBe("16000.00");
    expect(m.zrodloZakupu).toBe("zamowienie_hurtowni");
    // Termin minął (dostawa 20 dni temu) → odstąpienie odrzucone.
    await db().zamowienieKlienta.update({ where: { id: zam.id }, data: { dostarczono: new Date(Date.now() - 20 * 86_400_000) } });
    expect((await sprzedaz.odstapOdUmowy(z.id, null)).ok).toBe(false);
    await db().zamowienieKlienta.update({ where: { id: zam.id }, data: { dostarczono: new Date(Date.now() - 3 * 86_400_000) } });
    expect((await sprzedaz.odstapOdUmowy(z.id, "203.0.113.5")).ok).toBe(true);
    const po = await db().zamowienieKlienta.findUniqueOrThrow({ where: { id: zam.id } });
    expect(po.status).toBe("ODSTAPIENIE");
    expect(po.odstapiono).not.toBeNull();
    // Zwrot statusem dopiero po zwrocie pieniędzy.
    expect((await sprzedaz.zmienStatusPanel(zam.id, "ZWROT", sesja, "")).ok).toBe(false);
    await sprzedaz.zwrotPanel(zam.id, { kwotaGrosze: KWOTA, uzasadnienie: "odstąpienie od umowy", klucz: randomUUID() }, sesja);
    expect((await sprzedaz.zmienStatusPanel(zam.id, "ZWROT", sesja, "")).ok).toBe(true);
    const statusy = (await db().zdarzenieCrm.findMany({ where: { zamowienieId: zam.id, rodzaj: "zamowienie.status" }, orderBy: { utworzono: "asc" } })).map((e) => (e.dane as { zamowienie: { status: string } }).zamowienie.status);
    expect(statusy).toEqual(expect.arrayContaining(["zamowione", "wyslane", "dostarczone", "odstapienie", "zwrot"]));
  });
  /** Cena sprzedaży liczona z ceny zakupu w hurtowni wymaga reguł marży – na czas wyceny zestawu usuwamy cenę zakupu. */
  async function bezCenyZakupu<T>(f: () => Promise<T>): Promise<T> {
    await db().cena.deleteMany({ where: { produktId: produkt.id, hurtowniaId: hurtownia.id } });
    try { return await f(); } finally {
      await db().cena.create({ data: { produktId: produkt.id, zakupNetto: "8000.00", zrodlo: "hurtownia:test", hurtowniaId: hurtownia.id, obowiazujeOd: new Date("2026-01-01T00:00:00Z") } });
    }
  }
  async function opłaconeZapytanie() {
    return bezCenyZakupu(async () => {
      const z = await noweZapytanie();
      const w = await start(z.id, "CALOSC");
      expect(w.ok ? "" : w.blad).toBe("");
      expect((await sprzedaz.zaplacTestowo(z.id, platnoscZAdresu(w.ok ? w.adres : ""))).ok).toBe(true);
      return z;
    });
  }

  it("współbieżność: zmiana konfiguracji i rozpoczęcie płatności się serializują", async () => {
    await bezCenyZakupu(async () => { for (let i = 0; i < 6; i++) {
      const z = await noweZapytanie();
      const [w, zm] = await Promise.all([
        start(z.id, "CALOSC"),
        weryfikujKonfiguracje(inst.id, z.numer, "POPRAWIONA", "", "inst@test.invalid", { ilosci: [1, null], dodaj: [] }),
      ]);
      expect(zm.ok).toBe(true);
      const q = await db().zapytanie.findUniqueOrThrow({ where: { id: z.id } });
      const ilosc = (q.bom as { ilosc: number }[])[0].ilosc;
      expect(ilosc).toBe(1);
      const zam = await db().zamowienieKlienta.findUnique({ where: { zapytanieId: z.id }, include: { platnosci: true } });
      // Płatność przegrała wyścig: odrzucona komunikatem o zmianie konfiguracji (zamówienie nie powstało).
      if (!zam) { expect(w.ok ? "" : w.blad).toMatch(/zmieniła się/); continue; }
      // Albo płatność powstała po zmianie (kwota z nowego BOM), albo zmiana ją anulowała – nigdy oczekująca płatność za stary zestaw.
      if (zam.status === "OCZEKUJE_NA_PLATNOSC") expect(zam.kwotaBruttoGrosze).toBe(1_234_567);
      else expect(zam.status).toBe("ANULOWANE");
      for (const p of zam.platnosci.filter((x) => x.status === "OCZEKUJE")) expect(p.kwotaGrosze).toBe(zam.kwotaBruttoGrosze);
      if (zam.status === "ANULOWANE") expect(zam.platnosci.some((x) => x.status === "OCZEKUJE")).toBe(false);
    } });
  });

  it("współbieżność: równoległe zamówienia do hurtowni – jedno zamówienie i jeden e-mail", async () => {
    const z = await opłaconeZapytanie();
    // Tryb demo: wpłata testowa nie blokuje zamówienia w hurtowni.
    vi.stubEnv("DEMO_MODE", "true");
    try {
      const zam = await db().zamowienieKlienta.findUniqueOrThrow({ where: { zapytanieId: z.id } });
      const wyniki = await Promise.all(Array.from({ length: 4 }, () => sprzedaz.zamowWHurtowni(zam.id, hurtownia.id, sesja)));
      expect(wyniki.filter((x) => x.ok)).toHaveLength(1);
      const zh = await db().zamowienieHurtowni.findMany({ where: { zamowienieKlientaId: zam.id, status: { not: "ANULOWANE" } } });
      expect(zh).toHaveLength(1);
      expect(zh[0].status).toBe("WYSLANE");
      expect(await db().wiadomoscEmail.count({ where: { do: hurtownia.email!, temat: { contains: zh[0].numer } } })).toBe(1);
      expect((await db().zamowienieKlienta.findUniqueOrThrow({ where: { id: zam.id } })).status).toBe("ZAMOWIONE");
      // Ponowne wysłanie tego samego zamówienia: status inny niż „do wysłania” → odmowa, bez kolejnego e-maila.
      const { zmienStatusZamowienia } = await import("@/lib/hurtownie/zamowieniaSerwer");
      expect((await zmienStatusZamowienia(zh[0].id, "WYSLANE", sesja)).ok).toBe(false);
      expect(await db().wiadomoscEmail.count({ where: { do: hurtownia.email!, temat: { contains: zh[0].numer } } })).toBe(1);
    } finally {
      vi.stubEnv("DEMO_MODE", "");
    }
  });

  it("wysłanie do hurtowni przerwane, gdy zamówienie klienta nie jest już opłacone", async () => {
    const z = await opłaconeZapytanie();
    // Tryb demo: wpłata testowa nie blokuje zamówienia w hurtowni.
    vi.stubEnv("DEMO_MODE", "true");
    try {
      const zam = await db().zamowienieKlienta.findUniqueOrThrow({ where: { zapytanieId: z.id } });
      const { utworzZamowienie, zmienStatusZamowienia } = await import("@/lib/hurtownie/zamowieniaSerwer");
      const u = await utworzZamowienie({ numerZapytania: z.numer, hurtowniaId: hurtownia.id, sesja, zamowienieKlienta: { id: zam.id, adres: { odbiorca: "Jan", ulica: "Testowa 1", kodPocztowy: "00-001", miejscowosc: "Testowo", telefon: "500000000" } } });
      expect(u.ok).toBe(true);
      const zhId = u.ok ? u.id : "";
      expect((await zmienStatusZamowienia(zhId, "DO_WYSLANIA", sesja)).ok).toBe(true);
      // W międzyczasie klient odstąpił od umowy.
      expect((await sprzedaz.odstapOdUmowy(z.id, null)).ok).toBe(true);
      const r = await zmienStatusZamowienia(zhId, "WYSLANE", sesja);
      expect(r.ok).toBe(false);
      expect((await db().zamowienieHurtowni.findUniqueOrThrow({ where: { id: zhId } })).status).toBe("DO_WYSLANIA");
      expect(await db().wiadomoscEmail.count({ where: { do: hurtownia.email!, zapytanieId: z.id } })).toBe(0);
    } finally {
      vi.stubEnv("DEMO_MODE", "");
    }
  });
});
