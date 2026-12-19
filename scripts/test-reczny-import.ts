// Uruchomienie (serwer na :3106, .env wczytany): npx tsx --conditions=react-server scripts/test-reczny-import.ts
// Test ręczny fazy E na porcie 3106. Dane oznaczone demo, sprzątane na końcu (nie trafiają do seeda).
import { SignJWT } from "jose";
import { db } from "@/lib/db";
import { zatwierdzImport, PODGLAD_NIEAKTUALNY } from "@/lib/hurtownie/serwer";
import { skrotRaportu, type RaportImportu } from "@/lib/hurtownie/dopasowanie";
import { utworzZamowienie, zmienStatusZamowienia } from "@/lib/hurtownie/zamowieniaSerwer";
import { schematProfilu } from "@/lib/hurtownie/mapowanie";
import { KLUCZ_VAT } from "@/lib/hurtownie/ceny";

const URL0 = "http://localhost:3106";
const sesja = { email: "nadzor@demo.piecomat.pl", imie: "Nadzór (demo)", rola: "nadzor" as const };
const ok = (w: boolean, opis: string) => { console.log(`${w ? "OK  " : "BŁĄD"} ${opis}`); if (!w) process.exitCode = 1; };

// CP1250: tylko znaki z tej strony kodowej (ą ę ł ó ś ż …).
const cp1250 = (s: string) => {
  const mapa: Record<string, number> = { "ą": 0xb9, "ę": 0xea, "ł": 0xb3, "ó": 0xf3, "ś": 0x9c, "ż": 0xbf, "ź": 0x9f, "ć": 0xe6, "ń": 0xf1, "Ł": 0xa3 };
  return new Uint8Array([...s].map((c) => mapa[c] ?? c.charCodeAt(0)));
};

async function main() {
  const token = await new SignJWT({ ...sesja }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("1h").sign(new TextEncoder().encode(process.env.SESSION_SECRET!));
  const cookie = `pcm_sesja=${token}`;
  const p = await db().produkt.findMany({ where: { jestOsprzetem: false }, orderBy: { slug: "asc" }, take: 2 });
  const [p1, p2] = p;
  const przed = p.map((x) => ({ id: x.id, ean: x.ean, kod: x.kodProducenta }));
  const EAN = "5901234123457";
  const ids: Record<string, string> = {};
  // Stawka VAT sprzed testu – przywracana w finally (także gdy test przerwie wyjątek).
  const vatPrzed = await db().konfiguracja.findUnique({ where: { klucz: KLUCZ_VAT } });
  let vatZmieniony = false;
  try {
    await db().produkt.update({ where: { id: p1.id }, data: { ean: EAN } });
    await db().produkt.update({ where: { id: p2.id }, data: { kodProducenta: "TEST-KOD-1" } });
    const h = await db().hurtownia.create({ data: { nazwa: "Hurtownia testowa (demo)", demo: true } });
    ids.h = h.id;
    const prof = schematProfilu.parse({ nazwa: "CSV testowy", kodowanie: "auto", separator: "auto", dziesietny: "auto", naglowek: true, pominWierszy: 0, kolumny: { ean: "EAN", kodProducenta: "Kod producenta", nazwa: "Nazwa", cenaZakupuNetto: "Cena netto", dostepnosc: "Dostępność", jednostka: "J.m." } });
    const pr = await db().profilMapowania.create({ data: { ...prof, hurtowniaId: h.id, kolumny: prof.kolumny } });

    const csv = [
      "EAN;Kod producenta;Nazwa;Cena netto;Dostępność;J.m.",
      `${EAN};;"Kocioł ""testowy""; wersja A";"12 345,67";dostępny;szt.`,
      `;test kod 1;Zawór łączący;"1.234,5";na zamówienie;szt.`,
      `;NIEZNANY-9;Nowy produkt;99,9;;szt.`,
      `5901234123458;;Zły EAN;10;;szt.`,
      `;;Bez kodu;10;;szt.`,
      `;X-2;Bez ceny;;;szt.`,
    ].join("\r\n");
    const fd = new FormData();
    fd.set("hurtowniaId", h.id); fd.set("profilId", pr.id); fd.set("obowiazujeOd", "2026-12-01");
    fd.set("plik", new File([cp1250(csv)], "cennik-test.csv", { type: "text/csv" }));
    const bez = await fetch(`${URL0}/api/panel/ceny/import`, { method: "POST", body: fd });
    ok(bez.status === 401, `upload bez sesji → ${bez.status}`);
    const zly = new FormData(); for (const [k, v] of fd) zly.set(k, v); zly.set("plik", new File([new Uint8Array([0x50, 0x4b, 0, 0])], "cennik.csv"));
    const rz = await fetch(`${URL0}/api/panel/ceny/import`, { method: "POST", body: zly, headers: { cookie } });
    ok(rz.status === 422, `plik binarny odrzucony → ${rz.status} ${(await rz.json()).blad}`);
    const r = await fetch(`${URL0}/api/panel/ceny/import`, { method: "POST", body: fd, headers: { cookie } });
    const j = await r.json();
    ok(r.ok && !!j.id, `upload CSV (CP1250, ;, przecinek dziesiętny) → ${r.status}`);
    ids.im = j.id;
    const im = await db().importCennika.findUniqueOrThrow({ where: { id: j.id } });
    ok(im.kodowanie === "windows-1250" && im.separator === ";", `wykryto ${im.kodowanie}, separator ${im.separator}`);
    ok(im.dopasowane === 2 && im.nowe === 1 && im.bledy === 3, `raport: dopasowane ${im.dopasowane}, nowe ${im.nowe}, błędy ${im.bledy}`);
    const html = await (await fetch(`${URL0}/panel/ceny/importy/${j.id}`, { headers: { cookie } })).text();
    ok(html.includes("Kocioł &quot;testowy&quot;; wersja A") || html.includes('Kocioł "testowy"; wersja A'), "podgląd pokazuje polskie znaki i pole z cudzysłowami");
    ok(html.includes("Niepoprawny EAN") && html.includes("Brak ceny zakupu netto") && html.includes("Brak EAN i kodu producenta"), "błędy z powodami na stronie podglądu");
    const cenyPrzed = await db().cena.count({ where: { produktId: { in: [p1.id, p2.id] } } });
    const zNieaktualny = await zatwierdzImport(j.id, sesja, "inny-skrot");
    ok(!zNieaktualny.ok && zNieaktualny.blad === PODGLAD_NIEAKTUALNY, "zatwierdzenie z nieaktualnym skrótem podglądu odrzucone");
    const skrot = skrotRaportu((await db().importCennika.findUniqueOrThrow({ where: { id: j.id } })).raport as unknown as RaportImportu);
    const z = await zatwierdzImport(j.id, sesja, skrot);
    ok(z.ok && z.ok && (z as { zapisane: number }).zapisane === 2, "zatwierdzenie zapisuje 2 ceny");
    const z2 = await zatwierdzImport(j.id, sesja, skrot);
    ok(!z2.ok, "ponowne zatwierdzenie odrzucone");
    const cenyPo = await db().cena.findMany({ where: { produktId: { in: [p1.id, p2.id] }, importId: j.id } });
    ok(cenyPo.length === 2 && (await db().cena.count({ where: { produktId: { in: [p1.id, p2.id] } } })) === cenyPrzed + 2, "historia: nowe wiersze, nic nie nadpisane");
    ok(cenyPo.find((c) => c.produktId === p1.id)?.zakupNetto?.toNumber() === 12345.67 && cenyPo.find((c) => c.produktId === p2.id)?.zakupNetto?.toNumber() === 1234.5, "ceny 12 345,67 i 1.234,5 odczytane poprawnie");
    ok(cenyPo.every((c) => c.demo), "ceny oznaczone demo");

    let karta = await (await fetch(`${URL0}/panel/produkty/${p1.slug}`, { headers: { cookie } })).text();
    ok(karta.includes("Historia cen") && karta.includes("hurtownia:Hurtownia testowa (demo)"), "karta produktu: historia cen z importu");
    ok(karta.includes("Brak reguły marży"), "bez marży: wycena po kontakcie");
    const reg = await db().regulaMarzy.create({ data: { zakres: "PRODUKT", produktId: p1.id, marzaProc: 10, autor: "test ręczny (demo)", notatka: "demo – test", obowiazujeOd: new Date("2026-01-01") } });
    ids.reg = reg.id;
    karta = await (await fetch(`${URL0}/panel/produkty/${p1.slug}`, { headers: { cookie } })).text();
    ok(karta.includes("Brak stawki VAT"), "marża bez VAT: nadal wycena po kontakcie");
    vatZmieniony = true;
    await db().konfiguracja.upsert({ where: { klucz: KLUCZ_VAT }, update: { wartosc: { proc: 8 } }, create: { klucz: KLUCZ_VAT, wartosc: { proc: 8 } } });
    karta = await (await fetch(`${URL0}/panel/produkty/${p1.slug}`, { headers: { cookie } })).text();
    // 12 345,67 × 1,10 = 13 580,24 netto; × 1,08 = 14 666,66 brutto (wartości umowne testu)
    ok(/14\s666,66/.test(karta), "marża 10% (demo) + VAT 8% (demo) → 14 666,66 zł brutto");

    const marze = await fetch(`${URL0}/panel/ceny/marze`, { headers: { cookie } });
    ok(marze.ok && (await marze.text()).includes("demo – test"), "strona marż renderuje regułę");

    const q = await db().zapytanie.create({ data: {
      numer: "PCM-TEST-DEMO-1", imie: "Test (demo)", telefon: "500000000", kodPocztowy: "00-000", daneDomu: {}, demo: true, konfiguracjaStatus: "NIEZWERYFIKOWANA",
      bom: [
        { nazwa: `${p1.model}`, ilosc: 1, jednostka: "szt.", cena: null, rodzaj: "urzadzenie", slug: p1.slug, demo: true },
        { nazwa: "Zawór", ilosc: 2, jednostka: "szt.", cena: null, rodzaj: "osprzet", slug: p2.slug, demo: true },
        { nazwa: "Montaż", ilosc: 1, jednostka: "kpl.", cena: null, rodzaj: "montaz", demo: true },
      ],
    } });
    ids.q = q.id;
    const zn = await utworzZamowienie({ numerZapytania: q.numer, hurtowniaId: h.id, sesja });
    ok(!zn.ok, "zamówienie z niezweryfikowanej konfiguracji odrzucone");
    await db().zapytanie.update({ where: { id: q.id }, data: { konfiguracjaStatus: "ZATWIERDZONA" } });
    const zo = await utworzZamowienie({ numerZapytania: q.numer, hurtowniaId: h.id, sesja });
    ok(zo.ok, "zamówienie z BOM utworzone");
    if (zo.ok) {
      ids.zam = zo.id;
      const pos = await db().pozycjaZamowienia.findMany({ where: { zamowienieId: zo.id } });
      ok(pos.length === 2 && pos.every((x) => x.cenaZakupuNetto != null), "2 pozycje (bez montażu) z cenami hurtowni");
      ok(!(await zmienStatusZamowienia(zo.id, "DOSTARCZONE", sesja)).ok, "niedozwolone przejście odrzucone");
      ok((await zmienStatusZamowienia(zo.id, "DO_WYSLANIA", sesja)).ok, "SZKIC → DO_WYSLANIA");
      const w = await zmienStatusZamowienia(zo.id, "WYSLANE", sesja);
      ok(w.ok && "komunikat" in w && !!w.komunikat?.includes("NIE zostało wysłane"), "WYSLANE przez atrapę adaptera");
      const c = await fetch(`${URL0}/api/panel/zamowienia/${zo.id}/csv`, { headers: { cookie } });
      const t = new TextDecoder("utf-8", { ignoreBOM: true }).decode(new Uint8Array(await c.arrayBuffer())); // .text() usuwa BOM
      ok(c.ok && t.startsWith("﻿numer_zamowienia;") && t.includes("12345,67"), "eksport CSV zamówienia");
      ok((await fetch(`${URL0}/api/panel/zamowienia/${zo.id}/csv`)).status === 401, "eksport CSV bez sesji → 401");
      const strona = await fetch(`${URL0}/panel/zamowienia/${zo.id}`, { headers: { cookie } });
      ok(strona.ok && (await strona.text()).includes("wysłane (atrapa)"), "strona zamówienia");
    }
    for (const u of ["/panel/ceny", `/panel/ceny/hurtownie/${h.id}`, "/panel/zamowienia"]) {
      const s = await fetch(`${URL0}${u}`, { headers: { cookie } });
      ok(s.ok, `GET ${u} → ${s.status}`);
    }
    const audyt = await db().logAudytu.count({ where: { akcja: { startsWith: "cennikHurtowni." }, obiektId: j.id } });
    ok(audyt >= 2, `LogAudytu: ${audyt} wpisy importu`);
  } finally {
    // Sprzątanie danych testowych (demo) – nic nie zostaje w bazie.
    if (vatZmieniony) {
      if (vatPrzed) await db().konfiguracja.update({ where: { klucz: KLUCZ_VAT }, data: { wartosc: vatPrzed.wartosc ?? {} } });
      else await db().konfiguracja.deleteMany({ where: { klucz: KLUCZ_VAT } });
    }
    if (ids.zam) await db().zamowienieHurtowni.delete({ where: { id: ids.zam } });
    if (ids.q) await db().zapytanie.delete({ where: { id: ids.q } });
    if (ids.reg) await db().regulaMarzy.delete({ where: { id: ids.reg } });
    if (ids.h) {
      await db().cena.deleteMany({ where: { hurtowniaId: ids.h } });
      await db().powiazanieHurtowni.deleteMany({ where: { hurtowniaId: ids.h } });
      await db().importCennika.deleteMany({ where: { hurtowniaId: ids.h } });
      await db().profilMapowania.deleteMany({ where: { hurtowniaId: ids.h } });
      await db().hurtownia.delete({ where: { id: ids.h } });
    }
    for (const x of przed) await db().produkt.update({ where: { id: x.id }, data: { ean: x.ean, kodProducenta: x.kod } });
    console.log("Sprzątnięto dane testowe (demo).");
  }
}
main().finally(() => db().$disconnect());
