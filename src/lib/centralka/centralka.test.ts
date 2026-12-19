import { describe, expect, it } from "vitest";
import { czasRozmowy, schematZdarzenia, zastosujZdarzenie, type StanPolaczenia } from "./zdarzenia";
import { domyslneCentralki, nagrywajPolaczenie, scalCentralke, sprawdzCentralke } from "./ustawienia";
import { atrapaOperatora, formatNumeru, NAGLOWEK_PODPISU, podpiszWebhookAtrapy } from "./operator";
import { minutyDoKontaktu, statystykiPolaczen } from "./statystyki";

const start: StanPolaczenia = { status: "ZAINICJOWANE", odebrane: false, odebrano: null, zakonczono: null, czasSekund: null };
const t = (s: string) => new Date(`2026-12-07T10:${s}Z`);

describe("centralka – zmiana stanu połączenia", () => {
  it("odebrane, potem zakończone z czasem od operatora", () => {
    const a = zastosujZdarzenie(start, { status: "ODEBRANE", kiedy: t("00:00") })!;
    expect(a).toMatchObject({ status: "ODEBRANE", odebrane: true });
    const b = zastosujZdarzenie(a, { status: "ZAKONCZONE", kiedy: t("02:05"), czasSekund: 125 })!;
    expect(b).toMatchObject({ status: "ZAKONCZONE", odebrane: true, czasSekund: 125, zakonczono: t("02:05") });
  });
  it("zakończone bez czasu od operatora – czas liczony od odebrania", () => {
    const a = zastosujZdarzenie(start, { status: "ODEBRANE", kiedy: t("00:00") })!;
    expect(zastosujZdarzenie(a, { status: "ZAKONCZONE", kiedy: t("01:30") })!.czasSekund).toBe(90);
  });
  it("nieodebrane: odebrane = false, czas 0", () => {
    expect(zastosujZdarzenie(start, { status: "NIEODEBRANE", kiedy: t("00:30") })).toMatchObject({ status: "NIEODEBRANE", odebrane: false, czasSekund: 0 });
  });
  it("powtórzone i spóźnione zdarzenia nie cofają stanu", () => {
    const a = zastosujZdarzenie(start, { status: "ODEBRANE", kiedy: t("00:00") })!;
    expect(zastosujZdarzenie(a, { status: "ODEBRANE", kiedy: t("00:01") })).toBeNull();
    expect(zastosujZdarzenie(a, { status: "DZWONI", kiedy: t("00:02") })).toBeNull();
    const b = zastosujZdarzenie(a, { status: "ZAKONCZONE", kiedy: t("01:00"), czasSekund: 60 })!;
    expect(zastosujZdarzenie(b, { status: "NIEODEBRANE", kiedy: t("02:00") })).toBeNull();
  });
  it("przerwane po odebraniu (BLAD) zostaje odebrane", () => {
    const a = zastosujZdarzenie(start, { status: "ODEBRANE", kiedy: t("00:00") })!;
    expect(zastosujZdarzenie(a, { status: "BLAD", kiedy: t("00:40") })).toMatchObject({ odebrane: true, czasSekund: 40 });
  });
  it("schemat webhooka odrzuca nieznane pola, zły status i za długi czas", () => {
    const ok = { idPolaczenia: "atrapa-1", status: "ODEBRANE", kiedy: "2026-12-07T10:00:00Z" };
    expect(schematZdarzenia.safeParse(ok).success).toBe(true);
    expect(schematZdarzenia.safeParse({ ...ok, numerKlienta: "123" }).success).toBe(false);
    expect(schematZdarzenia.safeParse({ ...ok, status: "ZAINICJOWANE" }).success).toBe(false);
    expect(schematZdarzenia.safeParse({ ...ok, czasSekund: 86_401 }).success).toBe(false);
    expect(schematZdarzenia.safeParse({ ...ok, idPolaczenia: "a b<script>" }).success).toBe(false);
  });
  it("czas rozmowy po polsku", () => {
    expect(czasRozmowy(125)).toBe("2 min 05 s");
    expect(czasRozmowy(9)).toBe("9 s");
    expect(czasRozmowy(null)).toBe("—");
  });
});

describe("centralka – ustawienia i nagrywanie", () => {
  it("domyślnie wyłączona, bez nagrywania", () => {
    expect(scalCentralke(null)).toEqual(domyslneCentralki);
    expect(domyslneCentralki.wlaczony).toBe(false);
    expect(domyslneCentralki.nagrywanie).toBe(false);
  });
  it("nagrywanie wymaga komunikatu dla rozmówców", () => {
    expect(sprawdzCentralke({ ...domyslneCentralki, wlaczony: true, nagrywanie: true, komunikatNagrywania: "" })).toMatch(/komunikatu/);
    const u = { ...domyslneCentralki, wlaczony: true, nagrywanie: true, komunikatNagrywania: "Rozmowa jest nagrywana w celu obsługi zapytania." };
    expect(sprawdzCentralke(u)).toBeNull();
    expect(nagrywajPolaczenie(u)).toBe(true);
    expect(nagrywajPolaczenie({ ...u, wlaczony: false })).toBe(false);
    expect(nagrywajPolaczenie({ ...u, komunikatNagrywania: "" })).toBe(false);
  });
});

describe("centralka – atrapa operatora", () => {
  const naglowki = (h: Record<string, string>) => ({ get: (n: string) => h[n.toLowerCase()] ?? null });
  it("podpis webhooka: poprawny przechodzi, zmieniona treść, zły sekret i stary znacznik czasu – nie", () => {
    const body = JSON.stringify({ idPolaczenia: "atrapa-1", status: "ODEBRANE", kiedy: "2026-12-07T10:00:00Z" });
    const p = podpiszWebhookAtrapy("sekret-testowy-123456", body);
    expect(atrapaOperatora.sprawdzWebhook("sekret-testowy-123456", body, naglowki({ [NAGLOWEK_PODPISU]: p }))).toBe(true);
    expect(atrapaOperatora.sprawdzWebhook("sekret-testowy-123456", body + " ", naglowki({ [NAGLOWEK_PODPISU]: p }))).toBe(false);
    expect(atrapaOperatora.sprawdzWebhook("inny-sekret-123456789", body, naglowki({ [NAGLOWEK_PODPISU]: p }))).toBe(false);
    const stary = podpiszWebhookAtrapy("sekret-testowy-123456", body, Math.floor(Date.now() / 1000) - 3600);
    expect(atrapaOperatora.sprawdzWebhook("sekret-testowy-123456", body, naglowki({ [NAGLOWEK_PODPISU]: stary }))).toBe(false);
    expect(atrapaOperatora.sprawdzWebhook("sekret-testowy-123456", body, naglowki({}))).toBe(false);
  });
  it("numer pośredniczący atrapy jest nieistniejący (+48 000…) i stały dla zapytania", async () => {
    const a = await atrapaOperatora.przydzielNumer("z1");
    expect(a.numer).toMatch(/^\+48000\d{6}$/);
    expect((await atrapaOperatora.przydzielNumer("z1")).numer).toBe(a.numer);
    expect(formatNumeru("+48000123456")).toBe("+48 000 123 456");
  });
  it("połączenie atrapy nie zwraca prawdziwego identyfikatora operatora", async () => {
    expect((await atrapaOperatora.polacz({ numerInstalatora: "+48111111111", numerKlienta: "+48222222222", komunikatNagrywania: null, idKorelacji: "z" })).zewnetrzneId).toMatch(/^atrapa-/);
  });
});

describe("centralka – statystyki", () => {
  const p = (instalatorId: string, odebrane: boolean, czasSekund: number) => ({ instalatorId, zapytanieId: "z", rozpoczeto: t("00:00"), odebrane, czasSekund });
  it("liczy połączenia, odebrane, czas i medianę do pierwszego kontaktu", () => {
    const s = statystykiPolaczen([p("a", true, 60), p("a", false, 0), p("b", true, 30)], [
      { instalatorId: "a", przyjeto: t("00:00"), pierwszyKontakt: t("10:00") },
      { instalatorId: "a", przyjeto: t("00:00"), pierwszyKontakt: t("30:00") },
      { instalatorId: "a", przyjeto: t("00:00"), pierwszyKontakt: null },
    ]);
    expect(s.find((x) => x.instalatorId === "a")).toEqual({ instalatorId: "a", polaczenia: 2, odebrane: 1, odsetekOdebranych: 50, lacznieSekund: 60, zapytaniaZKontaktem: 2, medianaDoKontaktuMin: 20 });
    expect(s.find((x) => x.instalatorId === "b")?.medianaDoKontaktuMin).toBeNull();
  });
  it("kontakt przed przyjęciem (niespójne dane) nie zaniża statystyki", () => {
    expect(minutyDoKontaktu({ instalatorId: "a", przyjeto: t("10:00"), pierwszyKontakt: t("00:00") })).toBeNull();
  });
});
