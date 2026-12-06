import { describe, expect, it, vi } from "vitest";
import { idZadania, oczyscKomunikat, opiszBlad, trasaDoLogu, wpisLogu } from "./log";
import {
  cenyWiekowe, idLinku, nalezna, ocenOdpowiedz, poKolei, porownajZum, problemLinku, sprawdzLink, uzgodnijUwagi, wybierzLinki,
  type KlientHttp, type Problem, type UzycieLinku, type WynikHttp,
} from "./kontrole";
import { czytajStanKopii, czytajStanTestu, ocenStanSystemu, planAlertow, stanOgolny, trescAlertu } from "./monitoring";
import { domyslneUstawieniaSystemu, scalUstawieniaSystemu, sprawdzUstawieniaSystemu } from "./ustawienia";
import { cronAutoryzowany } from "./cron";
import { klientHttp, pobierzPrzypiete } from "./http";
import { atrapaZum, zrodloZum } from "./zum";

const teraz = new Date("2026-12-05T12:00:00Z");
const dniTemu = (n: number) => new Date(teraz.getTime() - n * 86_400_000);

describe("log JSON bez danych osobowych", () => {
  it("usuwa e-maile, telefony, tokeny, IP i parametry adresu", () => {
    const t = oczyscKomunikat("Błąd dla jan.kowalski@example.pl tel. +48 600 100 200 z 10.1.2.3 link /strefa?t=abc token abcdefghijklmnopqrstuvwxyz0123 Bearer xyz.abc");
    expect(t).not.toMatch(/kowalski|600 100|10\.1\.2\.3|t=abc|abcdefghijklmnop|xyz\.abc/);
    expect(t).toContain("[e-mail]");
    expect(t).toContain("[liczba]");
    expect(t).toContain("[ip]");
    expect(t).toContain("?[parametry]");
    expect(t).toContain("[token]");
  });
  it("zostawia zwykłe zdania i pytajniki", () => {
    expect(oczyscKomunikat("Czy działa? Nie wiadomo.")).toBe("Czy działa? Nie wiadomo.");
  });
  it("identyfikator żądania z nagłówka nginx albo losowy", () => {
    expect(idZadania("4f2a9c0e1b2d3e4f5a6b7c8d9e0f1a2b")).toBe("4f2a9c0e1b2d3e4f5a6b7c8d9e0f1a2b");
    expect(idZadania("zły nagłówek <script>")).toMatch(/^[0-9a-f-]{36}$/);
    expect(idZadania(undefined)).toMatch(/^[0-9a-f-]{36}$/);
  });
  it("trasa: wzorzec zamiast wartości; bez wzorca – parametry zamaskowane", () => {
    expect(trasaDoLogu("/app/strefa-klienta/[token]", "/strefa-klienta/abc")).toBe("/app/strefa-klienta/[token]");
    expect(trasaDoLogu(null, "/strefa-klienta/abcdefghijklmnopqrstu?x=1")).toBe("/strefa-klienta/[param]");
    expect(trasaDoLogu(null, "/zapytanie/PCM-2026-00123")).toBe("/zapytanie/[param]");
  });
  it("wpis to jedna linia JSON z poziomem i zdarzeniem", () => {
    const w = JSON.parse(wpisLogu("blad", "blad_serwera", { idZadania: "abc12345", komunikat: "a@b.pl" }, teraz));
    expect(w).toMatchObject({ czas: teraz.toISOString(), poziom: "blad", zdarzenie: "blad_serwera", idZadania: "abc12345", komunikat: "[e-mail]" });
  });
  it("opis błędu z digest", () => {
    const e = Object.assign(new TypeError("x"), { digest: "123" });
    expect(opiszBlad(e)).toEqual({ rodzaj: "TypeError", komunikat: "x", skrot: "123" });
  });
  it("komunikat obcięty do pierwszej linii", () => {
    expect(opiszBlad(new Error("Nie udało się\nSELECT * FROM x WHERE nazwisko = 'Kowalski'")).komunikat).toBe("Nie udało się");
  });
  it("błąd Prisma: tylko nazwa, kod i pierwsza linia (bez zapytania i wartości)", () => {
    class PrismaClientKnownRequestError extends Error { code = "P2002"; constructor(m: string) { super(m); this.name = "PrismaClientKnownRequestError"; } }
    const e = new PrismaClientKnownRequestError("\nInvalid `prisma.zapytanie.create()` invocation:\n{\n  data: { imie: \"Jan\", telefon: \"500100200\" }\n}\nUnique constraint failed");
    const o = opiszBlad(e);
    expect(o.rodzaj).toBe("PrismaClientKnownRequestError");
    expect(o.komunikat).toBe("[P2002] Invalid `prisma.zapytanie.create()` invocation:");
    expect(o.komunikat).not.toMatch(/Jan|500/);
  });
});

const atrapaHttp = (odp: Record<string, WynikHttp>, log: string[] = []): KlientHttp => ({
  zadanie: async (m, url) => { log.push(`${m} ${url}`); return odp[`${m} ${url}`] ?? odp[url] ?? { status: 200, blad: null }; },
});

describe("kontrola linków do dokumentów producentów", () => {
  it("HEAD odrzucony (405) → GET", async () => {
    const log: string[] = [];
    const w = await sprawdzLink("https://p.pl/a.pdf", atrapaHttp({ "HEAD https://p.pl/a.pdf": { status: 405, blad: null }, "GET https://p.pl/a.pdf": { status: 200, blad: null } }, log), 1000);
    expect(w.ok).toBe(true);
    expect(log).toEqual(["HEAD https://p.pl/a.pdf", "GET https://p.pl/a.pdf"]);
  });
  it("404 i 410 to błąd trwały, 500 i limit czasu – przejściowy", () => {
    expect(ocenOdpowiedz({ status: 404, blad: null })).toMatchObject({ ok: false, trwaly: true });
    expect(ocenOdpowiedz({ status: 410, blad: null })).toMatchObject({ ok: false, trwaly: true });
    expect(ocenOdpowiedz({ status: 503, blad: null })).toMatchObject({ ok: false, trwaly: false });
    expect(ocenOdpowiedz({ status: null, blad: "limit_czasu" })).toMatchObject({ ok: false, trwaly: false, blad: "przekroczony czas odpowiedzi" });
    expect(ocenOdpowiedz({ status: 301, blad: null }).ok).toBe(true);
  });
  const uzycia: UzycieLinku[] = [
    { url: "https://a.pl/dtr.pdf", obiekt: "Dokument", obiektId: "d1", produktId: "p1", nazwa: "DTR" },
    { url: "https://a.pl/dtr.pdf", obiekt: "Dokument", obiektId: "d2", produktId: "p2", nazwa: "DTR" },
    { url: "https://b.pl/karta.pdf", obiekt: "Produkt", obiektId: "p3", produktId: "p3", nazwa: "karta" },
    { url: "https://c.pl/x.pdf", obiekt: "WymaganieKominowe", obiektId: "w1", produktId: "p1", nazwa: "komin" },
    { url: "ftp://zly", obiekt: "Dokument", obiektId: "d3", produktId: "p1", nazwa: "zły" },
  ];
  it("wybiera niesprawdzone i najdawniej sprawdzane, bez duplikatów i złych adresów, w limicie", () => {
    const poprzednie = [
      { url: "https://b.pl/karta.pdf", sprawdzono: dniTemu(30), ok: true, bledyZRzedu: 0 },
      { url: "https://c.pl/x.pdf", sprawdzono: dniTemu(1), ok: true, bledyZRzedu: 0 },
    ];
    expect(wybierzLinki(uzycia, poprzednie, teraz, 7, 10)).toEqual(["https://a.pl/dtr.pdf", "https://b.pl/karta.pdf"]);
    expect(wybierzLinki(uzycia, poprzednie, teraz, 7, 1)).toEqual(["https://a.pl/dtr.pdf"]);
  });
  it("problem: 404 od razu (z listą miejsc użycia), błąd przejściowy dopiero za drugim razem", () => {
    const p = problemLinku("https://a.pl/dtr.pdf", ocenOdpowiedz({ status: 404, blad: null }), 1, uzycia)!;
    expect(p).toMatchObject({ rodzaj: "LINK_DOKUMENTU", obiektId: idLinku("https://a.pl/dtr.pdf"), produktId: "p1", odcisk: "http:404" });
    expect((p.szczegoly!.gdzie as unknown[]).length).toBe(2);
    const przejsciowy = ocenOdpowiedz({ status: 503, blad: null });
    expect(problemLinku("https://a.pl/dtr.pdf", przejsciowy, 1, uzycia)).toBeNull();
    expect(problemLinku("https://a.pl/dtr.pdf", przejsciowy, 2, uzycia)).not.toBeNull();
    expect(problemLinku("https://a.pl/dtr.pdf", ocenOdpowiedz({ status: 200, blad: null }), 0, uzycia)).toBeNull();
  });
  it("ogranicza równoległość", async () => {
    let naraz = 0, maks = 0;
    const w = await poKolei([1, 2, 3, 4, 5, 6], 2, async (n) => { naraz++; maks = Math.max(maks, naraz); await new Promise((r) => setTimeout(r, 5)); naraz--; return n * 2; });
    expect(w).toEqual([2, 4, 6, 8, 10, 12]);
    expect(maks).toBe(2);
  });
});

describe("adapter HTTP (bez sieci – atrapy DNS i pobierania)", () => {
  const dns = (mapa: Record<string, string>) => (async (host: string) => (mapa[host] ? [{ address: mapa[host], family: 4 }] : [])) as never;
  const odp = (status: number, location: string | null = null) => ({ status, location });
  it("odrzuca adresy prywatne i inne protokoły", async () => {
    const k = klientHttp(dns({ "wewn.pl": "10.0.0.5" }), async () => { throw new Error("nie powinno"); });
    expect(await k.zadanie("HEAD", "https://wewn.pl/a", 1000)).toMatchObject({ blad: "adres" });
    expect(await k.zadanie("HEAD", "http://127.0.0.1/a", 1000)).toMatchObject({ blad: "adres" });
    expect(await k.zadanie("HEAD", "file:///etc/passwd", 1000)).toMatchObject({ blad: "adres" });
  });
  it("ALLOW_PRIVATE_WEBHOOKS nie wyłącza ochrony w kontrolach linków", async () => {
    vi.stubEnv("ALLOW_PRIVATE_WEBHOOKS", "true");
    try {
      const k = klientHttp(dns({ "wewn.pl": "10.0.0.5" }), async () => { throw new Error("nie powinno"); });
      expect(await k.zadanie("HEAD", "https://wewn.pl/a", 1000)).toMatchObject({ blad: "adres" });
      expect(await k.zadanie("HEAD", "http://127.0.0.1/a", 1000)).toMatchObject({ blad: "adres" });
    } finally { vi.unstubAllEnvs(); }
  });
  it("łączy się z adresem sprawdzonym przed żądaniem (bez ponownego DNS)", async () => {
    const cele: string[] = [];
    let zapytan = 0;
    const szukaj = (async () => { zapytan++; return [{ address: zapytan === 1 ? "93.1.1.1" : "10.0.0.1", family: 4 }]; }) as never;
    const k = klientHttp(szukaj, async (_u, o) => { cele.push(o.cel.adres); return odp(200); });
    expect(await k.zadanie("HEAD", "https://p.pl/a", 1000)).toEqual({ status: 200, blad: null });
    expect(cele).toEqual(["93.1.1.1"]);
    expect(zapytan).toBe(1);
  });
  it("sprawdza każde przekierowanie (przekierowanie do sieci prywatnej odrzucone)", async () => {
    const k = klientHttp(dns({ "p.pl": "93.1.1.1", "wewn.pl": "192.168.1.1" }), async (u) => (u.hostname === "p.pl" ? odp(302, "http://wewn.pl/x") : odp(200)));
    expect(await k.zadanie("HEAD", "https://p.pl/a", 1000)).toMatchObject({ blad: "adres" });
  });
  it("podąża za przekierowaniem do publicznego adresu", async () => {
    const k = klientHttp(dns({ "p.pl": "93.1.1.1" }), async (u) => (u.pathname === "/stary" ? odp(301, "/nowy") : odp(200)));
    expect(await k.zadanie("HEAD", "https://p.pl/stary", 1000)).toEqual({ status: 200, blad: null });
  });
  it("nieznana nazwa → dns", async () => {
    const k = klientHttp(dns({}), async () => odp(200));
    expect(await k.zadanie("HEAD", "https://nieistnieje.pl/", 1000)).toMatchObject({ blad: "dns" });
  });
  it("pobieranie przypięte: połączenie z podanym IP niezależnie od nazwy w adresie", async () => {
    const { createServer } = await import("node:http");
    const naglowki: (string | undefined)[] = [];
    const serwer = createServer((req, res) => { naglowki.push(req.headers.host); res.writeHead(204).end(); });
    await new Promise<void>((ok) => serwer.listen(0, "127.0.0.1", ok));
    try {
      const port = (serwer.address() as { port: number }).port;
      const r = await pobierzPrzypiete(new URL(`http://nazwa-nie-istnieje.invalid:${port}/x`), { metoda: "HEAD", cel: { adres: "127.0.0.1", rodzina: 4 }, sygnal: AbortSignal.timeout(2000) });
      expect(r.status).toBe(204);
      expect(naglowki).toEqual([`nazwa-nie-istnieje.invalid:${port}`]);
    } finally { serwer.close(); }
  });
});

describe("wiekowe ceny", () => {
  const ceny = [
    { cenaId: "c1", produktId: "p1", produkt: "A", obowiazujeOd: dniTemu(200), zrodlo: "reczna" },
    { cenaId: "c2", produktId: "p2", produkt: "B", obowiazujeOd: dniTemu(10), zrodlo: "hurtownia:X" },
  ];
  it("null = nie sprawdzaj", () => expect(cenyWiekowe(ceny, teraz, null)).toEqual([]));
  it("starsze niż próg → do weryfikacji, odcisk = id ceny", () => {
    const w = cenyWiekowe(ceny, teraz, 90);
    expect(w).toHaveLength(1);
    expect(w[0]).toMatchObject({ rodzaj: "WIEK_CENY", obiektId: "p1", odcisk: "c1" });
    expect(w[0].opis).toContain("200 dni");
  });
});

describe("lista ZUM (adapter-atrapa)", () => {
  const produkty = [
    { id: "p1", producent: "Kotłospaw", model: "SlimKo Plus 16", listaZum: "NIEZNANE" as const },
    { id: "p2", producent: "Defro", model: "Evopell 12", listaZum: "TAK" as const },
    { id: "p3", producent: "SAS", model: "BIO COMPACT 15", listaZum: "NIEZNANE" as const },
    { id: "p4", producent: "Kamen", model: "DRX 15/20", listaZum: "TAK" as const },
  ];
  it("zgłasza rozbieżności, nazwy porównuje bez wielkości liter, spacji i polskich znaków", async () => {
    const wpisy = await atrapaZum([{ producent: "KOTLOSPAW", model: "slimko-plus 16" }, { producent: "Kamen", model: "DRX 15 / 20" }]).pobierz();
    const w = porownajZum(produkty, wpisy!);
    expect(w.map((p) => [p.obiektId, p.odcisk])).toEqual([["p1", "jest:NIEZNANE"], ["p2", "brak:TAK"]]);
  });
  it("źródło niewskazane → null (kontrola pominięta)", async () => {
    expect(await zrodloZum({}).pobierz()).toBeNull();
  });
});

describe("uzgodnienie z listą „do weryfikacji”", () => {
  const p = (obiektId: string, odcisk = "x"): Problem => ({ rodzaj: "WIEK_CENY", obiekt: "Produkt", obiektId, produktId: obiektId, opis: "o", odcisk });
  it("tworzy nowe, odświeża otwarte, nie otwiera rozpatrzonych z tym samym stanem, otwiera przy zmianie, zamyka ustąpione", () => {
    const ops = uzgodnijUwagi("WIEK_CENY", [
      { id: "u1", rodzaj: "WIEK_CENY", obiektId: "a", odcisk: "x", status: "OTWARTA" },
      { id: "u2", rodzaj: "WIEK_CENY", obiektId: "b", odcisk: "x", status: "ROZPATRZONA" },
      { id: "u3", rodzaj: "WIEK_CENY", obiektId: "c", odcisk: "x", status: "ROZPATRZONA" },
      { id: "u4", rodzaj: "WIEK_CENY", obiektId: "d", odcisk: "x", status: "OTWARTA" },
      { id: "u5", rodzaj: "WIEK_CENY", obiektId: "e", odcisk: "x", status: "OTWARTA" },
      { id: "u6", rodzaj: "WIEK_CENY", obiektId: "f", odcisk: "x", status: "ROZPATRZONA" },
    ], [p("a"), p("b"), p("c", "y"), p("n")], new Set(["a", "b", "c", "d", "f", "n"]));
    expect(ops.map((o) => `${o.typ}:${"id" in o ? o.id : o.problem.obiektId}`)).toEqual(["odswiez:u1", "otworz_ponownie:u3", "utworz:n", "zamknij:u4", "wyczysc_odcisk:u6"]);
  });
  it("należność kontroli", () => {
    expect(nalezna(null, 7, teraz)).toBe(true);
    expect(nalezna(dniTemu(8).toISOString(), 7, teraz)).toBe(true);
    expect(nalezna(dniTemu(2).toISOString(), 7, teraz)).toBe(false);
  });
});

describe("monitoring i alerty", () => {
  const u = domyslneUstawieniaSystemu;
  it("ocena stanu: baza, kolejka, kopia, test odtworzenia, błędy", () => {
    const a = ocenStanSystemu({
      baza: false, kolejka: { zalegle: 3, najstarszaMin: 45 }, kopia: { kiedy: new Date(teraz.getTime() - 30 * 3_600_000).toISOString(), plikBazy: "x", rozmiarBazy: 1, plikPlikow: null, rozmiarPlikow: null },
      test: { kiedy: dniTemu(1).toISOString(), wynik: "blad", plik: null, tabele: null, wiersze: null, komunikat: "brak tabel" }, bledyOstatniaGodzina: 2,
    }, u, teraz);
    expect(a.map((x) => x.klucz)).toEqual(["baza", "kolejka", "kopia", "test_odtworzenia", "bledy"]);
  });
  it("lokalnie (bez katalogu stanu kopii) nie alarmuje o kopiach; wszystko dobrze = brak alarmów", () => {
    expect(ocenStanSystemu({ baza: true, kolejka: { zalegle: 0, najstarszaMin: null }, bledyOstatniaGodzina: 0 }, u, teraz)).toEqual([]);
    expect(ocenStanSystemu({ baza: true, kolejka: null, kopia: null, test: null, bledyOstatniaGodzina: 0 }, u, teraz).map((x) => x.klucz)).toEqual(["kopia", "test_odtworzenia"]);
  });
  it("stan ogólny do /api/zdrowie", () => {
    expect(stanOgolny({ baza: false, kolejka: null }, 30)).toBe("awaria");
    expect(stanOgolny({ baza: true, kolejka: { zalegle: 1, najstarszaMin: 31 } }, 30)).toBe("uwaga");
    expect(stanOgolny({ baza: true, kolejka: { zalegle: 0, najstarszaMin: null } }, 30)).toBe("ok");
  });
  it("plan alertów: nowy od razu, trwający po ponowieniu, ustąpiony raz", () => {
    const a = { klucz: "kopia", opis: "stara kopia" };
    const p1 = planAlertow([a], {}, teraz, 6);
    expect(p1.wyslij).toHaveLength(1);
    const p2 = planAlertow([a], p1.nowyStan, new Date(teraz.getTime() + 3_600_000), 6);
    expect(p2.wyslij).toHaveLength(0);
    const p3 = planAlertow([a], p2.nowyStan, new Date(teraz.getTime() + 7 * 3_600_000), 6);
    expect(p3.wyslij).toHaveLength(1);
    expect(p3.nowyStan.kopia.od).toBe(teraz.toISOString());
    const p4 = planAlertow([], p3.nowyStan, teraz, 6);
    expect(p4.przywrocone).toEqual([{ klucz: "kopia", opis: "stara kopia" }]);
    expect(p4.nowyStan).toEqual({});
    expect(trescAlertu(p4, "staging")!.temat).toBe("[Piecomat staging] Przywrócono: kopia");
    expect(trescAlertu({ wyslij: [], przywrocone: [] }, "x")).toBeNull();
  });
  it("pliki stanu kopii – walidacja", () => {
    expect(czytajStanKopii({ kiedy: "2026-12-05T03:00:00Z", plikBazy: "piecomat-2026-12-05.dump", rozmiarBazy: 1234 })).toMatchObject({ rozmiarBazy: 1234, plikPlikow: null });
    expect(czytajStanKopii({ kiedy: "nie data" })).toBeNull();
    expect(czytajStanTestu({ kiedy: "2026-12-05T03:00:00Z", wynik: "ok", tabele: 60, wiersze: 1000 })).toMatchObject({ wynik: "ok", tabele: 60 });
    expect(czytajStanTestu({ kiedy: "2026-12-05T03:00:00Z", wynik: "?" })).toBeNull();
  });
});

describe("ustawienia i autoryzacja crona", () => {
  it("ceny domyślnie nie są sprawdzane (null), ZUM wyłączony", () => {
    expect(domyslneUstawieniaSystemu.cenyMaksWiekDni).toBeNull();
    expect(domyslneUstawieniaSystemu.zumWlaczone).toBe(false);
  });
  it("scala zapis z domyślnymi, odrzuca błędne pola", () => {
    expect(scalUstawieniaSystemu({ cenyMaksWiekDni: 90, linkiCoIleDni: -5, obce: 1 })).toMatchObject({ cenyMaksWiekDni: 90, linkiCoIleDni: 7 });
    expect(sprawdzUstawieniaSystemu({ ...domyslneUstawieniaSystemu, alertEmail: "zly" }).ok).toBe(false);
    expect(sprawdzUstawieniaSystemu({ ...domyslneUstawieniaSystemu, alertEmail: "alert@firma.pl", linkiCoIleDni: null }).ok).toBe(true);
  });
  it("cron: wymaga sekretu min. 16 znaków", () => {
    const s = "a".repeat(32);
    expect(cronAutoryzowany(`Bearer ${s}`, s)).toBe(true);
    expect(cronAutoryzowany(`Bearer ${"b".repeat(32)}`, s)).toBe(false);
    expect(cronAutoryzowany("Bearer krotki", "krotki")).toBe(false);
    expect(cronAutoryzowany(null, s)).toBe(false);
  });
});
