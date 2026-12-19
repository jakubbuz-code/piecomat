import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DaneZgloszenia } from "@/lib/instalatorzy/zgloszenie";

/** Testy logiki serwerowej konta instalatora na atrapie bazy (bez Postgresa). */
const m = vi.hoisted(() => {
  const fn = () => vi.fn();
  const baza = {
    logAudytu: { count: fn(), create: fn() },
    instalator: { findFirst: fn(), findUnique: fn(), create: fn(), updateMany: fn(), deleteMany: fn() },
    uzytkownik: { findUnique: fn(), findUniqueOrThrow: fn(), create: fn(), update: fn() },
    certyfikat: { create: fn(), deleteMany: fn() },
    plik: { create: fn(), findMany: fn(), deleteMany: fn() },
    obszarDzialania: { deleteMany: fn() },
    tokenJednorazowy: { findUnique: fn(), updateMany: fn(), create: fn() },
    $transaction: fn(),
  };
  return { baza, wyslijEmail: vi.fn(), uniewaznij: vi.fn(), usunZDysku: vi.fn(), zapiszNaDysku: vi.fn() };
});

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ db: () => m.baza, bazaDostepna: () => true }));
vi.mock("@/lib/email/serwer", () => ({ wyslijEmail: m.wyslijEmail, adresStrony: () => "https://piecomat.test" }));
vi.mock("@/lib/sesja", () => ({ uniewaznijStatusFirmy: m.uniewaznij }));
vi.mock("@/lib/pliki/katalog", () => ({ usunZDysku: m.usunZDysku, zapiszNaDysku: m.zapiszNaDysku, czytajZDysku: vi.fn() }));

const { zarejestrujInstalatora, zmienStatusKonta, aktywujKonto, wyslijLinkAktywacyjny, LIMIT_ZGLOSZEN_BEZ_IP_NA_GODZ } = await import("@/lib/instalatorzy/serwer");

const pdf = (nazwa = "oc.pdf") => new File([new TextEncoder().encode("%PDF-1.4 test")], nazwa);
const zlyPlik = () => new File([new TextEncoder().encode("MZ to nie jest pdf")], "cert.pdf");
const dane = (o: Partial<DaneZgloszenia> = {}) => ({
  nip: "1234563218", firma: "Instal", adres: "ul. Prosta 1", wojewodztwa: ["12"], powiaty: "", kategorie: ["kociol-pellet"],
  certyfikaty: [{ nazwa: "F-gaz", wazneDo: "" }], indeksyCertyfikatow: [0], ocWazneDo: "2027-06-30", osoba: "Jan", telefon: "600100200",
  email: "jan@firma.pl", odbior: "email", umowa: "tak", ...o,
}) as unknown as DaneZgloszenia;

beforeEach(() => {
  vi.clearAllMocks();
  const b = m.baza;
  b.logAudytu.count.mockResolvedValue(0);
  b.instalator.findFirst.mockResolvedValue(null);
  b.uzytkownik.findUnique.mockResolvedValue(null);
  b.instalator.create.mockResolvedValue({ id: "nowy" });
  b.plik.create.mockResolvedValue({ id: "plik1" });
  b.plik.findMany.mockResolvedValue([]);
  b.$transaction.mockImplementation(async (a: unknown) => (typeof a === "function" ? a(b) : Promise.all(a as Promise<unknown>[])));
  m.wyslijEmail.mockResolvedValue({ ok: true, id: "e1", odpowiedz: "" });
  m.zapiszNaDysku.mockResolvedValue("a".repeat(32));
});

describe("rejestracja – bez ujawniania istniejących firm", () => {
  it("pliki są sprawdzane (sygnatura) przed sprawdzeniem NIP/e-maila: istniejąca firma dostaje ten sam błąd co nowa", async () => {
    m.baza.instalator.findFirst.mockResolvedValue({ id: "istniejaca" });
    const w = await zarejestrujInstalatora(dane(), { oc: pdf(), certyfikaty: [zlyPlik()] }, "1.2.3.4");
    expect(w).toEqual({ ok: false, blad: expect.stringContaining("niedozwolony typ") });
    expect(m.baza.instalator.findFirst).not.toHaveBeenCalled();
    expect(m.baza.uzytkownik.findUnique).not.toHaveBeenCalled();

    m.baza.instalator.findFirst.mockResolvedValue(null);
    expect(await zarejestrujInstalatora(dane(), { oc: pdf(), certyfikaty: [zlyPlik()] }, "1.2.3.4")).toEqual(w);
  });

  it("istniejąca firma z poprawnymi plikami: ta sama odpowiedź i ten sam e-mail co nowa, bez zapisu", async () => {
    const nowa = await zarejestrujInstalatora(dane(), { oc: pdf(), certyfikaty: [pdf("c.pdf")] }, "1.2.3.4");
    const emailNowej = m.wyslijEmail.mock.calls[0][0];
    vi.clearAllMocks();
    m.baza.instalator.findFirst.mockResolvedValue({ id: "istniejaca" });
    m.wyslijEmail.mockResolvedValue({ ok: true });
    const istniejaca = await zarejestrujInstalatora(dane(), { oc: pdf(), certyfikaty: [pdf("c.pdf")] }, "1.2.3.4");
    expect(istniejaca).toEqual(nowa);
    expect(m.baza.instalator.create).not.toHaveBeenCalled();
    expect(m.wyslijEmail.mock.calls[0][0].temat).toBe(emailNowej.temat);
    expect(m.wyslijEmail.mock.calls[0][0].do).toBe(emailNowej.do);
  });

  it("brak IP: wspólny twardy limit globalny", async () => {
    m.baza.logAudytu.count.mockResolvedValue(LIMIT_ZGLOSZEN_BEZ_IP_NA_GODZ);
    const w = await zarejestrujInstalatora(dane(), { oc: pdf(), certyfikaty: [null] }, null);
    expect(w).toMatchObject({ ok: false, status: 429 });
    expect(m.baza.logAudytu.count.mock.calls[0][0].where.zmiany).toEqual({ path: ["ipKlucz"], equals: "brak-ip" });
  });
});

describe("rejestracja – wyścig zgłoszeń z tym samym NIP", () => {
  it("błąd po utworzeniu firmy: sprzątanie wyłącznie po id z tego żądania, nigdy po NIP", async () => {
    m.baza.certyfikat.create.mockRejectedValueOnce(new Error("awaria bazy"));
    await expect(zarejestrujInstalatora(dane(), { oc: pdf(), certyfikaty: [null] }, "1.2.3.4")).rejects.toThrow("awaria bazy");
    expect(m.baza.instalator.deleteMany).toHaveBeenCalledWith({ where: { id: "nowy", statusKonta: "ZGLOSZONY" } });
    for (const c of m.baza.instalator.deleteMany.mock.calls) expect(JSON.stringify(c)).not.toContain("1234563218");
    expect(m.baza.instalator.findUnique).not.toHaveBeenCalled();
  });

  it("równoległe zgłoszenie wygrało (konflikt unikalności NIP): nic nie usuwamy, odpowiedź jak przy istniejącej firmie", async () => {
    m.baza.instalator.create.mockRejectedValueOnce(Object.assign(new Error("Unique constraint"), { code: "P2002" }));
    const w = await zarejestrujInstalatora(dane(), { oc: pdf(), certyfikaty: [null] }, "1.2.3.4");
    expect(w).toEqual({ ok: true });
    expect(m.baza.instalator.deleteMany).not.toHaveBeenCalled();
    expect(m.baza.plik.deleteMany).not.toHaveBeenCalled();
  });
});

describe("aktywacja konta firmy", () => {
  const firma = { id: "f1", nazwa: "Instal", email: "jan@firma.pl", osobaKontaktowa: "Jan", statusKonta: "ZGLOSZONY", nipSprawdzono: new Date(), uzytkownicy: [] };

  it("e-mail zajęty: status się nie zmienia (wycofana transakcja), decyzję można ponowić", async () => {
    m.baza.instalator.findUnique.mockResolvedValue(firma);
    m.baza.instalator.updateMany.mockResolvedValue({ count: 1 });
    const zmiany: unknown[] = [];
    m.baza.$transaction.mockImplementation(async (f: unknown) => {
      if (typeof f !== "function") return Promise.all(f as Promise<unknown>[]);
      const proba: unknown[] = [];
      const tx = { ...m.baza, instalator: { ...m.baza.instalator, updateMany: async (a: unknown) => { proba.push(a); return { count: 1 }; } } };
      const w = await f(tx); // błąd → nic z „proba” nie trafia do „zmiany” (rollback)
      zmiany.push(...proba);
      return w;
    });
    m.baza.uzytkownik.findUnique.mockResolvedValueOnce({ id: "inne-konto" });
    const w1 = await zmienStatusKonta("f1", "AKTYWNY", "nadzor@x", null);
    expect(w1).toMatchObject({ ok: false, blad: expect.stringContaining("już używany") });
    expect(zmiany).toEqual([]);
    expect(m.baza.uzytkownik.create).not.toHaveBeenCalled();
    expect(m.uniewaznij).toHaveBeenCalledWith("f1");

    // Ponowienie po zmianie adresu: firma nadal ZGLOSZONY → aktywacja przechodzi.
    m.baza.uzytkownik.findUnique.mockResolvedValue(null);
    m.baza.uzytkownik.create.mockResolvedValue({ id: "u1" });
    m.baza.uzytkownik.findUniqueOrThrow.mockResolvedValue({ id: "u1", email: "jan@firma.pl", instalatorId: "f1" });
    const w2 = await zmienStatusKonta("f1", "AKTYWNY", "nadzor@x", null);
    expect(w2).toEqual({ ok: true });
    expect(zmiany).toHaveLength(1);
    expect(m.wyslijEmail).toHaveBeenCalledWith(expect.objectContaining({ szablon: "link_aktywacyjny" }));
  });

  it("status zmieniony w międzyczasie (inna decyzja nadzoru) – odmowa", async () => {
    m.baza.instalator.findUnique.mockResolvedValue(firma);
    m.baza.instalator.updateMany.mockResolvedValue({ count: 0 });
    expect(await zmienStatusKonta("f1", "AKTYWNY", "nadzor@x", null)).toMatchObject({ ok: false });
  });
});

describe("jednorazowe linki", () => {
  const jawny = "A".repeat(43);
  const token = (o: Record<string, unknown> = {}) => ({
    id: "t1", cel: "aktywacja", uzyto: null, wygasa: new Date(Date.now() + 3600_000), uzytkownikId: "u1",
    uzytkownik: { email: "jan@firma.pl", instalator: { statusKonta: "AKTYWNY" } }, ...o,
  });

  it("zużycie tokenu sprawdza też ważność i cel; hasło zapisywane w tej samej transakcji", async () => {
    m.baza.tokenJednorazowy.findUnique.mockResolvedValue(token({ cel: "haslo" }));
    m.baza.tokenJednorazowy.updateMany.mockResolvedValue({ count: 1 });
    const teraz = new Date();
    expect(await aktywujKonto(jawny, "Bardzo-Dlugie-Haslo-123", "Bardzo-Dlugie-Haslo-123", teraz)).toEqual({ ok: true });
    expect(m.baza.tokenJednorazowy.updateMany).toHaveBeenCalledWith({ where: { id: "t1", uzyto: null, cel: "haslo", wygasa: { gt: teraz } }, data: { uzyto: teraz } });
    expect(m.baza.uzytkownik.update).toHaveBeenCalled();
    expect(m.baza.logAudytu.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ akcja: "konto.haslo.zmiana" }) }));
  });

  it("token zużyty równolegle albo wygasły w międzyczasie – hasło się nie zmienia", async () => {
    m.baza.tokenJednorazowy.findUnique.mockResolvedValue(token());
    m.baza.tokenJednorazowy.updateMany.mockResolvedValue({ count: 0 });
    expect(await aktywujKonto(jawny, "Bardzo-Dlugie-Haslo-123", "Bardzo-Dlugie-Haslo-123")).toMatchObject({ ok: false });
    expect(m.baza.uzytkownik.update).not.toHaveBeenCalled();
  });

  it("token o nieznanym celu jest odrzucany", async () => {
    m.baza.tokenJednorazowy.findUnique.mockResolvedValue(token({ cel: "inny" }));
    expect(await aktywujKonto(jawny, "Bardzo-Dlugie-Haslo-123", "Bardzo-Dlugie-Haslo-123")).toMatchObject({ ok: false });
    expect(m.baza.tokenJednorazowy.updateMany).not.toHaveBeenCalled();
  });

  it("reset hasła przez nadzór: osobny cel „haslo”, osobny szablon, poprzednie linki unieważnione", async () => {
    m.baza.uzytkownik.findUniqueOrThrow.mockResolvedValue({ id: "u1", email: "jan@firma.pl", instalatorId: "f1" });
    await wyslijLinkAktywacyjny("u1", "Instal", "nadzor@x", "haslo");
    expect(m.baza.tokenJednorazowy.updateMany).toHaveBeenCalledWith({ where: { uzytkownikId: "u1", uzyto: null }, data: { uzyto: expect.any(Date) } });
    expect(m.baza.tokenJednorazowy.create).toHaveBeenCalledWith({ data: expect.objectContaining({ cel: "haslo" }) });
    expect(m.wyslijEmail).toHaveBeenCalledWith(expect.objectContaining({ szablon: "link_zmiany_hasla" }));
  });
});
