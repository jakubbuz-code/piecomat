/**
 * Testy księgi portfela na prawdziwej bazie PostgreSQL (blokady, transakcje, trigger niezmienialności).
 * Uruchamiane, gdy DATABASE_URL wskazuje bazę z migracją portfela; w przeciwnym razie pomijane.
 * Każdy test tworzy własną firmę testową i sprząta po sobie.
 */
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { BladPortfela, korekta, OPCJE_TX, pobierzOplate, saldo, zaksiegujDoladowanie, zapiszWpis, zwrocOplate } from "./ksiega";
import { sprawdzStatusKsef, utworzRoboczaZDoladowania, wyslijDoKsef } from "./fakturyBaza";
import { atrapaKsef } from "./ksef";
import { domyslneFaktur } from "./ustawienia";

async function polacz(): Promise<PrismaClient | null> {
  if (!process.env.DATABASE_URL) return null;
  const p = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL, max: 12 }) });
  try {
    await p.wpisPortfela.count();
    return p;
  } catch {
    await p.$disconnect().catch(() => {});
    return null;
  }
}

const p = await polacz();
const firmy: string[] = [];
const ROK_TESTOWY = 2001; // licznik faktur w roku, którego nie używa aplikacja

// Kwoty w testach to dowolne liczby groszy – nie są cenami ani stawkami aplikacji.
async function nowaFirma(): Promise<string> {
  const id = `test-portfel-${randomUUID()}`;
  const nip = String(Math.floor(Math.random() * 1e10)).padStart(10, "9");
  await p!.instalator.create({ data: { id, nazwa: "Firma testowa portfela", nip: `T${nip}`, aktywny: true } });
  firmy.push(id);
  return id;
}

async function doladuj(instalatorId: string, kwotaGrosze: number) {
  const pl = await p!.platnoscPortfela.create({ data: { instalatorId, kwotaGrosze, operator: "atrapa", kto: "test" } });
  await p!.$transaction((tx) => zaksiegujDoladowanie(tx, pl.id, "test"), OPCJE_TX);
  return pl.id;
}

const oplata = (instalatorId: string, zapytanieId: string, cenaGrosze: number | null, blokada = true) =>
  p!.$transaction((tx) => pobierzOplate(tx, { zapytanieId, numer: zapytanieId, instalatorId, cenaGrosze, blokadaUjemnegoSalda: blokada, kto: "test" }), OPCJE_TX);

afterAll(async () => {
  if (!p) return;
  const faktury = await p.faktura.findMany({ where: { instalatorId: { in: firmy } }, select: { id: true } });
  await p.logAudytu.deleteMany({ where: { obiektId: { in: faktury.map((f) => f.id) } } });
  await p.faktura.deleteMany({ where: { instalatorId: { in: firmy } } });
  await p.licznikFaktur.deleteMany({ where: { rok: ROK_TESTOWY } });
  // Księga jest niezmienialna (trigger); sprzątanie testów wyłącza trigger tylko wewnątrz tej transakcji.
  await p.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`ALTER TABLE "WpisPortfela" DISABLE TRIGGER "WpisPortfela_niezmienialny"`);
    await tx.wpisPortfela.deleteMany({ where: { instalatorId: { in: firmy } } });
    await tx.$executeRawUnsafe(`ALTER TABLE "WpisPortfela" ENABLE TRIGGER "WpisPortfela_niezmienialny"`);
  });
  await p.platnoscPortfela.deleteMany({ where: { instalatorId: { in: firmy } } });
  await p.instalator.deleteMany({ where: { id: { in: firmy } } });
  await p.$disconnect();
});

describe.skipIf(!p)("księga portfela (baza danych)", () => {
  it("saldo = suma wpisów; doładowanie jest idempotentne", async () => {
    const f = await nowaFirma();
    expect(await saldo(p!, f)).toBe(0);
    const plId = await doladuj(f, 5000);
    await p!.$transaction((tx) => zaksiegujDoladowanie(tx, plId, "test"), OPCJE_TX); // podwójne potwierdzenie
    await doladuj(f, 2500);
    expect(await saldo(p!, f)).toBe(7500);
    const wpisy = await p!.wpisPortfela.findMany({ where: { instalatorId: f }, orderBy: { utworzono: "asc" } });
    expect(wpisy).toHaveLength(2);
    expect(wpisy.map((w) => w.saldoPoGrosze)).toEqual([5000, 7500]);
    expect((await p!.platnoscPortfela.findUniqueOrThrow({ where: { id: plId } })).status).toBe("OPLACONA");
  });

  it("opłata za zapytanie pobierana raz; zwrot oddaje dokładnie opłatę, też raz", async () => {
    const f = await nowaFirma();
    await doladuj(f, 3000);
    const a = await oplata(f, "zap-1", 1200);
    const b = await oplata(f, "zap-1", 1200);
    expect(a?.nowy).toBe(true);
    expect(b?.nowy).toBe(false);
    expect(await saldo(p!, f)).toBe(1800);

    const zwrot = () => p!.$transaction((tx) => zwrocOplate(tx, { zapytanieId: "zap-1", numer: "zap-1", instalatorId: f, zgloszenieId: "zg-1", kto: "nadzór" }), OPCJE_TX);
    const z1 = await zwrot();
    const z2 = await zwrot();
    expect(z1?.wpis.kwotaGrosze).toBe(1200);
    expect(z1?.wpis.rodzaj).toBe("ZWROT_ZAPYTANIE");
    expect(z2?.nowy).toBe(false);
    expect(await saldo(p!, f)).toBe(3000);
  });

  it("zwrot bez pobranej opłaty (rozliczenia wyłączone) niczego nie zapisuje", async () => {
    const f = await nowaFirma();
    const z = await p!.$transaction((tx) => zwrocOplate(tx, { zapytanieId: "zap-x", numer: "zap-x", instalatorId: f, zgloszenieId: "zg-x", kto: "nadzór" }), OPCJE_TX);
    expect(z).toBeNull();
    expect(await p!.wpisPortfela.count({ where: { instalatorId: f } })).toBe(0);
  });

  it("brak ceny zapytania = rozliczenia wyłączone: brak wpisu, saldo bez zmian", async () => {
    const f = await nowaFirma();
    expect(await oplata(f, "zap-bez-ceny", null)).toBeNull();
    expect(await p!.wpisPortfela.count({ where: { instalatorId: f } })).toBe(0);
  });

  it("blokada ujemnego salda: brak środków → błąd; bez blokady saldo może spaść poniżej zera", async () => {
    const f = await nowaFirma();
    await doladuj(f, 500);
    await expect(oplata(f, "zap-a", 1000)).rejects.toMatchObject({ kod: "BRAK_SRODKOW" });
    expect(await saldo(p!, f)).toBe(500);
    await oplata(f, "zap-b", 1000, false);
    expect(await saldo(p!, f)).toBe(-500);
  });

  it("równoległe obciążenia: nigdy poniżej zera, dokładnie tyle opłat, na ile starcza środków", async () => {
    const f = await nowaFirma();
    await doladuj(f, 10 * 700);
    const wyniki = await Promise.allSettled(Array.from({ length: 25 }, (_, i) => oplata(f, `zap-r-${i}`, 700)));
    const udane = wyniki.filter((w) => w.status === "fulfilled");
    const odrzucone = wyniki.filter((w) => w.status === "rejected") as PromiseRejectedResult[];
    expect(udane).toHaveLength(10);
    expect(odrzucone).toHaveLength(15);
    expect(odrzucone.every((w) => w.reason instanceof BladPortfela && w.reason.kod === "BRAK_SRODKOW")).toBe(true);
    expect(await saldo(p!, f)).toBe(0);
    const wpisy = await p!.wpisPortfela.findMany({ where: { instalatorId: f }, orderBy: { saldoPoGrosze: "desc" } });
    expect(wpisy.every((w) => w.saldoPoGrosze >= 0)).toBe(true);
    // Saldo po każdym wpisie jest unikalne i spójne z sumą (brak „zgubionych” aktualizacji).
    expect(new Set(wpisy.map((w) => w.saldoPoGrosze)).size).toBe(wpisy.length);
  });

  it("równoległe powtórzenia tej samej operacji dają jeden wpis", async () => {
    const f = await nowaFirma();
    await doladuj(f, 5000);
    const wyniki = await Promise.all(Array.from({ length: 10 }, () => oplata(f, "zap-dup", 900)));
    expect(wyniki.filter((w) => w?.nowy)).toHaveLength(1);
    expect(await saldo(p!, f)).toBe(4100);
  });

  it("klucz idempotencji z innymi danymi → konflikt", async () => {
    const f = await nowaFirma();
    await doladuj(f, 5000);
    await oplata(f, "zap-k", 900);
    await expect(oplata(f, "zap-k", 901)).rejects.toMatchObject({ kod: "KONFLIKT_KLUCZA" });
  });

  it("korekta nadzoru wymaga uzasadnienia i jest idempotentna po kluczu formularza", async () => {
    const f = await nowaFirma();
    const kor = (uz: string) => p!.$transaction((tx) => korekta(tx, { instalatorId: f, kwotaGrosze: 300, uzasadnienie: uz, kto: "nadzór", klucz: "formularz-1" }), OPCJE_TX);
    await expect(kor("x")).rejects.toBeInstanceOf(BladPortfela);
    await kor("Rekompensata za awarię");
    await kor("Rekompensata za awarię");
    expect(await saldo(p!, f)).toBe(300);
  });

  it("wpisy są niezmienialne (trigger w bazie)", async () => {
    const f = await nowaFirma();
    await doladuj(f, 100);
    const w = await p!.wpisPortfela.findFirstOrThrow({ where: { instalatorId: f } });
    await expect(p!.wpisPortfela.update({ where: { id: w.id }, data: { kwotaGrosze: 999 } })).rejects.toThrow();
    await expect(p!.wpisPortfela.delete({ where: { id: w.id } })).rejects.toThrow();
    await expect(p!.$transaction((tx) => zapiszWpis(tx, { instalatorId: f, rodzaj: "KOREKTA", kwotaGrosze: 0, kluczIdempotencji: "zero", kto: "t" }))).rejects.toMatchObject({ kod: "ZLA_KWOTA" });
  });
});

describe.skipIf(!p)("faktury z doładowań (baza danych, atrapa KSeF)", () => {
  const sprzedawca = { nazwa: "Sprzedawca testowy", nip: "1111111111", adres: "ul. Testowa 1, 00-001 Warszawa", rachunek: "" };

  it("bez stawki VAT fakturowanie jest wyłączone", async () => {
    const f = await nowaFirma();
    const pl = await doladuj(f, 1000);
    const w = await utworzRoboczaZDoladowania(p!, pl, domyslneFaktur, "nadzór");
    expect(w).toEqual({ ok: false, blad: expect.stringMatching(/stawka VAT do ustalenia/) });
  });

  it("robocza → wysłana (numer z licznika) → odrzucona przy błędnym NIP nabywcy; numer KSeF tylko po przyjęciu", async () => {
    const f = await nowaFirma();
    const pl = await doladuj(f, 12300);
    const u = { stawkaVatProc: 10, sprzedawca };
    const w = await utworzRoboczaZDoladowania(p!, pl, u, "nadzór");
    expect(w.ok).toBe(true);
    const id = (w as { id: string }).id;
    expect((await utworzRoboczaZDoladowania(p!, pl, u, "nadzór"))).toEqual({ ok: true, id }); // jedna faktura na płatność
    const fa = await p!.faktura.findUniqueOrThrow({ where: { id } });
    expect(fa.status).toBe("ROBOCZA");
    expect(fa.numer).toBeNull();
    expect(fa.nettoGrosze + fa.vatGrosze).toBe(12300);

    expect(await wyslijDoKsef(p!, id, { ...u, sprzedawca: { ...sprzedawca, nip: "" } }, atrapaKsef, "nadzór")).toMatchObject({ ok: false });
    expect(await wyslijDoKsef(p!, id, u, atrapaKsef, "nadzór", new Date(`${ROK_TESTOWY}-06-01T10:00:00Z`))).toEqual({ ok: true });
    const wyslana = await p!.faktura.findUniqueOrThrow({ where: { id } });
    expect(wyslana.status).toBe("WYSLANA");
    expect(wyslana.numer).toMatch(new RegExp(`^FV/${ROK_TESTOWY}/\\d{5}$`));
    expect(wyslana.numerReferencyjnyKsef).toMatch(/^ATRAPA-REF-/);
    // NIP nabywcy w firmie testowej jest niepoprawny → atrapa odrzuca
    const s = await sprawdzStatusKsef(p!, id, atrapaKsef, "nadzór");
    expect(s).toEqual({ ok: true, status: "ODRZUCONA" });
    const odrz = await p!.faktura.findUniqueOrThrow({ where: { id } });
    expect(odrz.numerKsef).toBeNull();
    expect(odrz.komunikatKsef).toMatch(/NIP nabywcy/);
  });

  it("przyjęta faktura dostaje numer KSeF z atrapy; równoległe wysyłki nadają kolejne numery bez duplikatów", async () => {
    const f = await nowaFirma();
    const u = { stawkaVatProc: 10, sprzedawca };
    const ids: string[] = [];
    for (let i = 0; i < 3; i++) {
      const w = await utworzRoboczaZDoladowania(p!, await doladuj(f, 1000 + i), u, "nadzór");
      ids.push((w as { id: string }).id);
    }
    // Firma testowa ma celowo błędny NIP (unikalność w bazie) – w kopii nabywcy na fakturze wpisujemy poprawny.
    await p!.faktura.updateMany({ where: { id: { in: ids } }, data: { nabywca: { nazwa: "Firma testowa", nip: "1111111111", adres: null } } });
    const teraz = new Date(`${ROK_TESTOWY}-06-02T10:00:00Z`);
    await Promise.all(ids.map((id) => wyslijDoKsef(p!, id, u, atrapaKsef, "nadzór", teraz)));
    const numery = (await p!.faktura.findMany({ where: { id: { in: ids } } })).map((x) => x.numer);
    expect(new Set(numery).size).toBe(3);
    const s = await sprawdzStatusKsef(p!, ids[0], atrapaKsef, "nadzór");
    expect(s).toEqual({ ok: true, status: "PRZYJETA" });
    const fa = await p!.faktura.findUniqueOrThrow({ where: { id: ids[0] } });
    expect(fa.numerKsef).toMatch(/-ATRAPA-/);
    expect(await sprawdzStatusKsef(p!, ids[0], atrapaKsef, "nadzór")).toEqual({ ok: true, status: "PRZYJETA" });
  });
});
