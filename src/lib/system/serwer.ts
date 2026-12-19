import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Prisma } from "@/generated/prisma/client";
import { bazaDostepna, db } from "@/lib/db";
import { wyslijEmail } from "@/lib/email/serwer";
import { klientHttp } from "./http";
import { zrodloZum } from "./zum";
import { loguj, opiszBlad, trasaDoLogu, idZadania as nowyIdZadania } from "./log";
import {
  cenyWiekowe, idLinku, nalezna, poKolei, porownajZum, problemLinku, sprawdzLink, uzgodnijUwagi, wybierzLinki,
  type KlientHttp, type Operacja, type Problem, type Rodzaj, type UzycieLinku, type ZrodloZum,
} from "./kontrole";
import { czytajStanKopii, czytajStanTestu, ocenStanSystemu, planAlertow, stanOgolny, trescAlertu, type StanAlertow, type StanKopii, type StanSystemu, type StanTestuOdtworzenia } from "./monitoring";
import { KLUCZ_STANU_ALERTOW, KLUCZ_STANU_KONTROLI, KLUCZ_USTAWIEN_SYSTEMU, scalUstawieniaSystemu, sprawdzUstawieniaSystemu, type StanKontroli, type UstawieniaSystemu } from "./ustawienia";

const MIN = 60_000;

export const wersjaAplikacji = () => process.env.WERSJA_COMMIT || "lokalna";
export const nazwaSrodowiska = () => process.env.SRODOWISKO || "lokalne";

/** Czas pracy procesu aplikacji i moment startu. */
export function czasPracyProcesu(teraz = new Date()) {
  const sek = Math.floor(process.uptime());
  return { sek, start: new Date(teraz.getTime() - sek * 1000) };
}

// ───────── Ustawienia ─────────

export async function wczytajUstawieniaSystemu(): Promise<UstawieniaSystemu> {
  const k = await db().konfiguracja.findUnique({ where: { klucz: KLUCZ_USTAWIEN_SYSTEMU } });
  return scalUstawieniaSystemu(k?.wartosc);
}

export async function zapiszUstawieniaSystemu(wartosc: unknown, kto: string) {
  const w = sprawdzUstawieniaSystemu(wartosc);
  if (!w.ok) return w;
  const v = w.wartosc as unknown as Prisma.InputJsonValue;
  await db().$transaction(async (tx) => {
    const przed = await tx.konfiguracja.findUnique({ where: { klucz: KLUCZ_USTAWIEN_SYSTEMU } });
    await tx.konfiguracja.upsert({ where: { klucz: KLUCZ_USTAWIEN_SYSTEMU }, update: { wartosc: v, zatwierdzil: kto }, create: { klucz: KLUCZ_USTAWIEN_SYSTEMU, wartosc: v, zatwierdzil: kto } });
    await tx.logAudytu.create({ data: { akcja: "konfiguracja.system", obiekt: "Konfiguracja", obiektId: KLUCZ_USTAWIEN_SYSTEMU, zmiany: { kto, przed: (przed?.wartosc ?? null) as Prisma.InputJsonValue, po: v } as Prisma.InputJsonValue } });
  });
  return w;
}

async function wczytajJson<T>(klucz: string, domyslna: T): Promise<T> {
  const k = await db().konfiguracja.findUnique({ where: { klucz } });
  return (k?.wartosc as T | undefined) ?? domyslna;
}
async function zapiszJson(klucz: string, wartosc: unknown) {
  const v = wartosc as Prisma.InputJsonValue;
  await db().konfiguracja.upsert({ where: { klucz }, update: { wartosc: v, zatwierdzil: "system" }, create: { klucz, wartosc: v, zatwierdzil: "system" } });
}

export const wczytajStanKontroli = () => wczytajJson<StanKontroli>(KLUCZ_STANU_KONTROLI, {});
export const wczytajStanAlertow = () => wczytajJson<StanAlertow>(KLUCZ_STANU_ALERTOW, {});

// ───────── Stan: kolejka, kopie, błędy ─────────

export async function stanKolejki(teraz = new Date()) {
  const w = await db().dostarczenie.aggregate({ where: { status: { in: ["W_KOLEJCE", "PONAWIANE"] } }, _count: { _all: true }, _min: { kiedy: true } });
  const najstarsza = w._min.kiedy;
  return { zalegle: w._count._all, najstarszaMin: najstarsza ? Math.max(0, Math.floor((teraz.getTime() - najstarsza.getTime()) / MIN)) : null };
}

async function czytajPlik(nazwa: string): Promise<unknown> {
  const katalog = process.env.KATALOG_STANU_KOPII;
  if (!katalog) return undefined;
  try { return JSON.parse(await readFile(path.join(katalog, nazwa), "utf8")); } catch { return null; }
}

/** undefined = katalog stanu kopii nieskonfigurowany (lokalnie); null = brak pliku albo niepoprawny. */
export async function stanKopii(): Promise<{ kopia: StanKopii | null | undefined; test: StanTestuOdtworzenia | null | undefined }> {
  const [k, t] = await Promise.all([czytajPlik("ostatnia-kopia.json"), czytajPlik("test-odtworzenia.json")]);
  return { kopia: k === undefined ? undefined : czytajStanKopii(k), test: t === undefined ? undefined : czytajStanTestu(t) };
}

/** Odpowiedź /api/zdrowie – bez danych osobowych i szczegółów błędów. */
export async function zdrowie(teraz = new Date()) {
  const podstawa = { wersja: wersjaAplikacji(), czasPracySek: Math.floor(process.uptime()), czas: teraz.toISOString() };
  if (!bazaDostepna()) return { kod: 503, tresc: { ok: false, stan: "awaria" as const, baza: "brak konfiguracji", kolejka: null, ...podstawa } };
  try {
    await db().$queryRaw`SELECT 1`;
  } catch {
    return { kod: 503, tresc: { ok: false, stan: "awaria" as const, baza: "niedostępna", kolejka: null, ...podstawa } };
  }
  let kolejka: Awaited<ReturnType<typeof stanKolejki>> | null = null;
  let progKolejki = 30;
  try {
    kolejka = await stanKolejki(teraz);
    progKolejki = (await wczytajUstawieniaSystemu()).kolejkaMaksWiekMin;
  } catch { kolejka = null; }
  const stan = stanOgolny({ baza: true, kolejka }, progKolejki);
  return { kod: 200, tresc: { ok: true, stan, baza: "ok", kolejka, ...podstawa } };
}

// ───────── Błędy serwera ─────────

export interface KontekstBledu { naglowki?: Record<string, string | string[] | undefined>; sciezka?: string | null; metoda?: string | null; wzorzecTrasy?: string | null }

/** Log JSON (stdout) i wpis do tabeli BladSerwera (gdy baza działa). Nigdy nie rzuca. */
export async function zapiszBladSerwera(e: unknown, k: KontekstBledu = {}) {
  const opis = opiszBlad(e);
  const id = nowyIdZadania(k.naglowki?.["x-request-id"]);
  const trasa = trasaDoLogu(k.wzorzecTrasy, k.sciezka);
  const metoda = k.metoda?.slice(0, 10) ?? null;
  loguj("blad", "blad_serwera", { idZadania: id, trasa, metoda, rodzaj: opis.rodzaj, komunikat: opis.komunikat, skrot: opis.skrot, wersja: wersjaAplikacji() });
  if (!bazaDostepna()) return;
  try {
    await db().bladSerwera.create({ data: { idZadania: id, trasa, metoda, rodzaj: opis.rodzaj, komunikat: opis.komunikat, skrot: opis.skrot } });
  } catch {
    // baza niedostępna – wpis został w logu
  }
}

export const ostatnieBledy = (ile = 30) => db().bladSerwera.findMany({ orderBy: { kiedy: "desc" }, take: ile });

// ───────── Zadania kontrolne ─────────

async function zastosuj(rodzaj: Rodzaj, wykryte: Problem[], sprawdzone: Set<string>, teraz: Date) {
  const istniejace = await db().uwagaKontrolna.findMany({ where: { rodzaj, obiektId: { in: [...new Set([...sprawdzone, ...wykryte.map((p) => p.obiektId)])] } }, select: { id: true, rodzaj: true, obiektId: true, odcisk: true, status: true } });
  const ops: Operacja[] = uzgodnijUwagi(rodzaj, istniejace, wykryte, sprawdzone);
  const dane = (p: Problem) => ({ opis: p.opis, odcisk: p.odcisk, produktId: p.produktId, obiekt: p.obiekt, szczegoly: (p.szczegoly ?? undefined) as Prisma.InputJsonValue | undefined, ostatnioWykryto: teraz });
  for (const o of ops) {
    if (o.typ === "utworz") await db().uwagaKontrolna.create({ data: { rodzaj, obiektId: o.problem.obiektId, wykryto: teraz, ...dane(o.problem) } });
    else if (o.typ === "odswiez") await db().uwagaKontrolna.update({ where: { id: o.id }, data: dane(o.problem) });
    else if (o.typ === "otworz_ponownie") await db().uwagaKontrolna.update({ where: { id: o.id }, data: { ...dane(o.problem), status: "OTWARTA", wykryto: teraz, rozpatrzyl: null, rozpatrzono: null, notatka: null } });
    else if (o.typ === "zamknij") await db().uwagaKontrolna.update({ where: { id: o.id }, data: { status: "ROZPATRZONA", rozpatrzyl: "system", rozpatrzono: teraz, notatka: "Problem ustąpił przy kolejnej kontroli." } });
    else await db().uwagaKontrolna.update({ where: { id: o.id }, data: { odcisk: "" } });
  }
  return ops;
}

async function uzyciaLinkow(): Promise<UzycieLinku[]> {
  const [dok, prod, komin] = await Promise.all([
    db().dokument.findMany({ select: { id: true, url: true, nazwa: true, produktId: true } }),
    db().produkt.findMany({ where: { OR: [{ sourceUrl: { not: null } }, { interwalPrzegladuZrodlo: { not: null } }] }, select: { id: true, model: true, sourceUrl: true, interwalPrzegladuZrodlo: true } }),
    db().wymaganieKominowe.findMany({ where: { sourceUrl: { not: null } }, select: { id: true, klucz: true, sourceUrl: true, produktId: true } }),
  ]);
  return [
    ...dok.map((d) => ({ url: d.url, obiekt: "Dokument" as const, obiektId: d.id, produktId: d.produktId, nazwa: d.nazwa })),
    ...prod.flatMap((p) => [p.sourceUrl, p.interwalPrzegladuZrodlo].filter((u): u is string => !!u).map((url) => ({ url, obiekt: "Produkt" as const, obiektId: p.id, produktId: p.id, nazwa: `źródło: ${p.model}` }))),
    ...komin.map((k) => ({ url: k.sourceUrl!, obiekt: "WymaganieKominowe" as const, obiektId: k.id, produktId: k.produktId, nazwa: `wymaganie kominowe: ${k.klucz}` })),
  ];
}

export async function kontrolaLinkow(u: UstawieniaSystemu, teraz: Date, klient: KlientHttp) {
  if (u.linkiCoIleDni == null) return null;
  const uzycia = await uzyciaLinkow();
  const poprzednie = await db().sprawdzenieLinku.findMany({ where: { url: { in: [...new Set(uzycia.map((x) => x.url.trim()))] } } });
  const doSprawdzenia = wybierzLinki(uzycia, poprzednie, teraz, u.linkiCoIleDni, u.linkiNaPrzebieg);
  const poprzednio = new Map(poprzednie.map((p) => [p.url, p]));
  const wyniki = await poKolei(doSprawdzenia, 4, async (url) => ({ url, w: await sprawdzLink(url, klient, u.linkiLimitCzasuSek * 1000) }));
  const wykryte: Problem[] = [];
  for (const { url, w } of wyniki) {
    const bledyZRzedu = w.ok ? 0 : (poprzednio.get(url)?.bledyZRzedu ?? 0) + 1;
    await db().sprawdzenieLinku.upsert({ where: { url }, update: { sprawdzono: teraz, ok: w.ok, kodHttp: w.kodHttp, blad: w.blad, bledyZRzedu }, create: { url, sprawdzono: teraz, ok: w.ok, kodHttp: w.kodHttp, blad: w.blad, bledyZRzedu } });
    const p = problemLinku(url, w, bledyZRzedu, uzycia);
    if (p) wykryte.push(p);
  }
  // Uwagi zamykamy tylko dla adresów sprawdzonych z wynikiem OK (błąd przejściowy nie zamyka otwartej uwagi).
  const sprawdzone = new Set(wyniki.filter((x) => x.w.ok || wykryte.some((p) => p.obiektId === idLinku(x.url))).map((x) => idLinku(x.url)));
  await zastosuj("LINK_DOKUMENTU", wykryte, sprawdzone, teraz);
  return { kiedy: teraz.toISOString(), sprawdzono: wyniki.length, bledy: wykryte.length };
}

export async function kontrolaCen(u: UstawieniaSystemu, teraz: Date) {
  if (u.cenyMaksWiekDni == null) return null;
  const ceny = await db().cena.findMany({ distinct: ["produktId"], orderBy: [{ produktId: "asc" }, { obowiazujeOd: "desc" }], select: { id: true, produktId: true, obowiazujeOd: true, zrodlo: true, produkt: { select: { model: true, producent: { select: { nazwa: true } } } } } });
  const wykryte = cenyWiekowe(ceny.map((c) => ({ cenaId: c.id, produktId: c.produktId, produkt: `${c.produkt.producent.nazwa} ${c.produkt.model}`, obowiazujeOd: c.obowiazujeOd, zrodlo: c.zrodlo })), teraz, u.cenyMaksWiekDni);
  await zastosuj("WIEK_CENY", wykryte, new Set(ceny.map((c) => c.produktId)), teraz);
  return { kiedy: teraz.toISOString(), wiekowe: wykryte.length };
}

export async function kontrolaZum(u: UstawieniaSystemu, teraz: Date, zrodlo: ZrodloZum) {
  if (!u.zumWlaczone) return null;
  const wpisy = await zrodlo.pobierz();
  if (!wpisy) return { kiedy: teraz.toISOString(), rozbieznosci: null, uwaga: "Źródło listy ZUM niewskazane – kontrola pominięta (do decyzji właściciela)." };
  const produkty = await db().produkt.findMany({ where: { jestOsprzetem: false }, select: { id: true, model: true, listaZum: true, producent: { select: { nazwa: true } } } });
  const wykryte = porownajZum(produkty.map((p) => ({ id: p.id, producent: p.producent.nazwa, model: p.model, listaZum: p.listaZum })), wpisy);
  await zastosuj("LISTA_ZUM", wykryte, new Set(produkty.map((p) => p.id)), teraz);
  return { kiedy: teraz.toISOString(), rozbieznosci: wykryte.length };
}

export interface ZaleznosciKontroli { teraz?: Date; klient?: KlientHttp; zum?: ZrodloZum; wymus?: boolean }

/** Okresowe zadania kontrolne (wywoływane co godzinę z /api/cron/kontrole); każda kontrola sama sprawdza, czy jest należna. */
export async function uruchomKontrole(z: ZaleznosciKontroli = {}) {
  const teraz = z.teraz ?? new Date();
  const u = await wczytajUstawieniaSystemu();
  const stan = await wczytajStanKontroli();
  const nowy: StanKontroli = { ...stan };
  const wynik: Record<string, unknown> = {};
  const zadanie = async (nazwa: keyof StanKontroli, coIleDni: number | null, f: () => Promise<StanKontroli[keyof StanKontroli]>) => {
    if (coIleDni == null || (!z.wymus && !nalezna(stan[nazwa]?.kiedy, coIleDni, teraz))) { wynik[nazwa] = "pominięto"; return; }
    try {
      const w = await f();
      wynik[nazwa] = w ?? "wyłączona";
      if (w) (nowy as Record<string, unknown>)[nazwa] = w;
    } catch (e) {
      wynik[nazwa] = "błąd";
      await zapiszBladSerwera(e, { wzorzecTrasy: `kontrola:${nazwa}` });
    }
  };
  // Linki: przebieg co godzinę (porcjami), interwał per adres pilnuje wybierzLinki.
  await zadanie("linki", u.linkiCoIleDni == null ? null : 0, () => kontrolaLinkow(u, teraz, z.klient ?? klientHttp()));
  await zadanie("ceny", u.cenyMaksWiekDni == null ? null : 1, () => kontrolaCen(u, teraz));
  await zadanie("zum", u.zumWlaczone ? u.zumCoIleDni : null, () => kontrolaZum(u, teraz, z.zum ?? zrodloZum()));
  await zapiszJson(KLUCZ_STANU_KONTROLI, nowy);
  return wynik;
}

export async function rozpatrzUwage(id: string, kto: string, notatka: string) {
  const u = await db().uwagaKontrolna.findUnique({ where: { id } });
  if (!u || u.status !== "OTWARTA") return false;
  await db().$transaction([
    db().uwagaKontrolna.update({ where: { id }, data: { status: "ROZPATRZONA", rozpatrzyl: kto, rozpatrzono: new Date(), notatka: notatka || null } }),
    db().logAudytu.create({ data: { akcja: "kontrola.rozpatrzono", obiekt: "UwagaKontrolna", obiektId: id, zmiany: { kto, rodzaj: u.rodzaj, opis: u.opis, notatka } } }),
  ]);
  return true;
}

export const otwarteUwagi = () => db().uwagaKontrolna.findMany({ where: { status: "OTWARTA" }, orderBy: [{ rodzaj: "asc" }, { wykryto: "desc" }], take: 300, include: { produkt: { select: { slug: true, model: true, producent: { select: { nazwa: true } } } } } });

// ───────── Alerty ─────────

/** Wysyłka alertu: e-mail przez adapter (atrapa, dopóki brak dostawcy) i opcjonalnie webhook ALERT_WEBHOOK_URL. */
export async function wyslijAlert(temat: string, tekst: string, adresEmail?: string | null): Promise<{ email: boolean; webhook: boolean | null }> {
  let email = false;
  const adres = adresEmail || process.env.EMAIL_AWARYJNY || "";
  if (adres) {
    try { email = (await wyslijEmail({ do: adres, szablon: "alert_systemowy", temat, tekst })).ok; } catch { email = false; }
  }
  let webhook: boolean | null = null;
  const url = process.env.ALERT_WEBHOOK_URL;
  if (url) {
    try {
      const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: `${temat}\n${tekst}`, content: `${temat}\n${tekst}`.slice(0, 1900), temat, tekst }), signal: AbortSignal.timeout(10_000), redirect: "error" });
      await r.body?.cancel().catch(() => {});
      webhook = r.ok;
    } catch { webhook = false; }
  }
  loguj(email || webhook ? "ostrzezenie" : "blad", "alert", { temat, email, webhook });
  return { email, webhook };
}

/** Ocena stanu i alerty (co godzinę z /api/cron/kontrole). */
export async function sprawdzIAlertuj(teraz = new Date()) {
  const u = await wczytajUstawieniaSystemu();
  const { kopia, test } = await stanKopii();
  const [kolejka, bledy] = await Promise.all([stanKolejki(teraz), db().bladSerwera.count({ where: { kiedy: { gte: new Date(teraz.getTime() - 60 * MIN) } } })]);
  const s: StanSystemu = { baza: true, kolejka, kopia, test, bledyOstatniaGodzina: bledy };
  const alarmy = ocenStanSystemu(s, u, teraz);
  const plan = planAlertow(alarmy, await wczytajStanAlertow(), teraz, u.alertPonowienieGodz);
  const tresc = trescAlertu(plan, nazwaSrodowiska());
  if (tresc) await wyslijAlert(tresc.temat, tresc.tekst, u.alertEmail);
  await zapiszJson(KLUCZ_STANU_ALERTOW, plan.nowyStan);
  return { alarmy: alarmy.map((a) => a.klucz), wyslano: plan.wyslij.length, przywrocono: plan.przywrocone.length };
}

/** Sprzątanie: wpisy błędów starsze niż 30 dni. */
export async function sprzatnijBledy(teraz = new Date()) {
  const r = await db().bladSerwera.deleteMany({ where: { kiedy: { lt: new Date(teraz.getTime() - 30 * 24 * 60 * MIN) } } });
  return r.count;
}
