import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { dodajReklamePdf, type ReklamaPdf } from "./reklama";
import { marka } from "@/config/marka";
import { kw, kwota } from "@/lib/format";
import { etykietyDomu } from "@/lib/parametry";
import { przedzialyRokuBudowy } from "@/lib/konfiguracja";
import { etykietaKlasy } from "@/lib/zestawy";
import { etykietaDotacji } from "@/lib/dotacje/reguly";
import type { wycenaZParametrow } from "@/lib/wycenaZParametrow";

type Dane = Awaited<ReturnType<typeof wycenaZParametrow>>;

export const hex = (h: string) => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
export const K = { granat: hex(marka.kolory.granatNocy), zar: hex(marka.kolory.zar), szary: hex(marka.kolory.tekstPomocniczy), ramka: hex(marka.kolory.popiol), dotacja: hex(marka.kolory.dotacja), bursztyn: hex("#B45309") };
// Formatowanie pl-PL używa twardych/wąskich spacji – w PDF zamieniamy na zwykłe.
export const t = (s: string) => s.replace(/[  ]/g, " ").replace(/−/g, "-");

export const A4 = { w: 595.28, h: 841.89 };
export const M = 48;

export class Uklad {
  strona!: PDFPage;
  y = 0;
  constructor(private doc: PDFDocument, public f: PDFFont, public fb: PDFFont, private stopka: (p: PDFPage) => void) { this.nowa(); }
  nowa() { this.strona = this.doc.addPage([A4.w, A4.h]); this.y = A4.h - M; this.stopka(this.strona); }
  miejsce(h: number) { if (this.y - h < M + 40) this.nowa(); }
  /** Zawijanie tekstu do szerokości. */
  linie(tekst: string, rozmiar: number, szer: number, font = this.f): string[] {
    const wynik: string[] = [];
    for (const akapit of t(tekst).split("\n")) {
      let l = "";
      for (const slowo of akapit.split(" ")) {
        const proba = l ? `${l} ${slowo}` : slowo;
        if (font.widthOfTextAtSize(proba, rozmiar) > szer && l) { wynik.push(l); l = slowo; } else l = proba;
      }
      wynik.push(l);
    }
    return wynik;
  }
  tekst(tekst: string, o: { rozmiar?: number; bold?: boolean; kolor?: ReturnType<typeof rgb>; x?: number; szer?: number; odstep?: number } = {}) {
    const r = o.rozmiar ?? 10, font = o.bold ? this.fb : this.f, x = o.x ?? M, szer = o.szer ?? A4.w - M - x;
    for (const l of this.linie(tekst, r, szer, font)) {
      this.miejsce(r * 1.4);
      this.strona.drawText(l, { x, y: this.y - r, size: r, font, color: o.kolor ?? K.granat });
      this.y -= r * 1.4;
    }
    this.y -= o.odstep ?? 0;
  }
  wPrawo(tekst: string, y: number, o: { rozmiar?: number; bold?: boolean; kolor?: ReturnType<typeof rgb> } = {}) {
    const r = o.rozmiar ?? 10, font = o.bold ? this.fb : this.f, s = t(tekst);
    this.strona.drawText(s, { x: A4.w - M - font.widthOfTextAtSize(s, r), y: y - r, size: r, font, color: o.kolor ?? K.granat });
  }
  kreska(odstep = 8) { this.miejsce(odstep * 2); this.y -= odstep; this.strona.drawLine({ start: { x: M, y: this.y }, end: { x: A4.w - M, y: this.y }, thickness: 0.7, color: K.ramka }); this.y -= odstep; }
  naglowek(tekst: string) { this.miejsce(80); this.y -= 8; this.tekst(tekst, { rozmiar: 13, bold: true, odstep: 4 }); }
  /** Wiersz: opis po lewej (zawijany), kwota po prawej. */
  wiersz(lewo: string, prawo: string, o: { bold?: boolean; kolor?: ReturnType<typeof rgb>; pod?: string } = {}) {
    const r = 10, szer = A4.w - 2 * M - 130;
    const linie = this.linie(lewo, r, szer, o.bold ? this.fb : this.f);
    this.miejsce(linie.length * r * 1.4 + (o.pod ? 12 : 0));
    const yStart = this.y;
    this.wPrawo(prawo, yStart, { bold: o.bold, kolor: o.kolor });
    for (const l of linie) { this.strona.drawText(l, { x: M, y: this.y - r, size: r, font: o.bold ? this.fb : this.f, color: o.kolor ?? K.granat }); this.y -= r * 1.4; }
    if (o.pod) for (const l of this.linie(o.pod, 8, szer)) { this.strona.drawText(l, { x: M, y: this.y - 8, size: 8, font: this.f, color: K.szary }); this.y -= 11; }
    this.y -= 3;
  }
}

export async function pdfWyceny(d: Dane, teraz = new Date(), reklama: ReklamaPdf | null = null): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const katalog = path.join(process.cwd(), "assets", "fonts");
  const [reg, bold] = await Promise.all([readFile(path.join(katalog, "DejaVuSans.ttf")), readFile(path.join(katalog, "DejaVuSans-Bold.ttf"))]);
  const f = await doc.embedFont(reg, { subset: true });
  const fb = await doc.embedFont(bold, { subset: true });
  doc.setTitle("Wycena orientacyjna – Piecomat");
  doc.setAuthor("Piecomat");
  doc.setLanguage("pl-PL");
  doc.setCreationDate(teraz);

  const z = d.zestaw;
  const demo = Boolean(d.lok?.demo || d.wynik.demo || z?.bom.some((b) => b.demo) || z?.produkt.demo || z?.schemat?.demo);
  const data = new Intl.DateTimeFormat("pl-PL", { dateStyle: "long", timeZone: "Europe/Warsaw" }).format(teraz);

  const stopka = (p: PDFPage) => {
    const tekst = t(`Piecomat to serwis prywatnej firmy, niezwiązany z programem rządowym ani NFOŚiGW. Wycena z ${data}.`);
    p.drawText(tekst, { x: M, y: M - 24, size: 7.5, font: f, color: K.szary });
    if (demo) p.drawText("DANE POKAZOWE (DEMO) – to nie jest prawdziwa oferta", { x: M, y: M - 12, size: 7.5, font: fb, color: K.zar });
  };
  const u = new Uklad(doc, f, fb, stopka);

  // Nagłówek z logotypem (napis jak w znaku: „pieco” granat, „mat” żar).
  const s = u.strona;
  s.drawRectangle({ x: M, y: u.y - 26, width: 26, height: 26, color: K.granat });
  s.drawCircle({ x: M + 13, y: u.y - 13, size: 7, borderColor: hex(marka.kolory.plomien), borderWidth: 2 });
  s.drawText("pieco", { x: M + 34, y: u.y - 20, size: 20, font: fb, color: K.granat });
  s.drawText("mat", { x: M + 34 + fb.widthOfTextAtSize("pieco", 20), y: u.y - 20, size: 20, font: fb, color: K.zar });
  u.wPrawo("Dobierz. Policz. Ogrzej.", u.y - 6, { rozmiar: 9, kolor: K.szary });
  u.y -= 44;
  u.tekst("Wycena orientacyjna z montażem", { rozmiar: 18, bold: true });
  u.tekst(`Przygotowana ${data}. Ostateczną cenę potwierdza instalator po kontakcie lub oględzinach.`, { rozmiar: 9, kolor: K.szary, odstep: 4 });
  if (demo) u.tekst("Ta wycena zawiera dane pokazowe (demo): urządzenia, ceny lub cenniki nie są prawdziwą ofertą.", { rozmiar: 9, bold: true, kolor: K.zar, odstep: 2 });

  u.naglowek("Dom");
  const rok = przedzialyRokuBudowy.find((p) => p.klucz === d.dane.rokBudowy)?.etykieta ?? "nie wiem";
  const pary: [string, string][] = [
    ["Lokalizacja", d.lok ? `${d.dane.kodPocztowy} ${d.lok.gmina}, pow. ${d.lok.powiat}, woj. ${d.lok.wojewodztwo}` : `${d.dane.kodPocztowy || "—"} (kod nierozpoznany)`],
    ["Metraż", d.dane.metraz ? `${d.dane.metraz} m²` : "nie wiem"],
    ["Rok budowy", rok],
    ["Ocieplenie", etykietyDomu.ocieplenie[d.dane.ocieplenie]],
    ["Ogrzewanie", etykietyDomu.ogrzewanie[d.dane.ogrzewanie]],
    ["Komin", etykietyDomu.komin[d.komin]],
  ];
  for (const [a, b] of pary) u.wiersz(a, b);
  u.kreska(4);
  u.wiersz("Zapotrzebowanie na moc grzewczą", kw(d.wynik.mocKw), { bold: true, pod: `C.O.: ${kw(d.wynik.mocCoKw)}; C.W.U.: ${d.wynik.cwu.mocKw == null ? "do weryfikacji" : kw(d.wynik.cwu.mocKw)}. Wartości uśrednione zatwierdzane przez nadzór techniczny${d.wynik.demo ? " (część pokazowa – demo)" : ""}.` });
  u.wiersz("Zasobnik C.W.U.", d.wynik.cwu.zasobnikL == null ? "do weryfikacji" : `${d.wynik.cwu.zasobnikL} l`);
  if (d.wynik.doWeryfikacji) u.tekst(`Do weryfikacji: ${d.wynik.powodyWeryfikacji.join(" ")}`, { rozmiar: 9, kolor: K.bursztyn });

  u.naglowek(`Zestaw: ${d.katalog.kategoria(d.wybrana)?.nazwa ?? d.wybrana} – wersja ${etykietaKlasy[d.klasa]}`);
  if (!z) {
    u.tekst("Brak urządzenia w bazie dla tej mocy i wersji. Wycena po kontakcie z instalatorem.", { kolor: K.szary });
  } else {
    for (const b of z.bom) u.wiersz(`${b.nazwa}${b.ilosc !== 1 ? ` × ${b.ilosc} ${b.jednostka}` : ""}${b.demo && !/\(demo\)/i.test(b.nazwa) ? " (demo)" : ""}`, kwota(b.cena), { pod: b.uwaga });
    u.kreska(4);
    u.wiersz("Razem z montażem", kwota(z.suma), { bold: true });
    u.wiersz(`Szacunek dotacji${z.szacunekDotacji.demo ? " (demo)" : ""}`, z.dotacja == null ? etykietaDotacji(z.szacunekDotacji) : `- ${kwota(z.dotacja)}`, { kolor: K.dotacja });
    u.wiersz("Do zapłaty po dotacji", z.suma != null && (z.dotacja != null || z.szacunekDotacji.status === "niekwalifikowane") ? kwota(z.suma - (z.dotacja ?? 0)) : kwota(null), { bold: true });
    u.tekst(`Cena montażu: ${z.cennikMontazu}. Dotacja: ${z.szacunekDotacji.powod}. Decyzję o dofinansowaniu podejmuje fundusz.`, { rozmiar: 8.5, kolor: K.szary, odstep: 2 });
    if (d.przepisyWybranej.status === "niedozwolone" || d.przepisyWybranej.status === "do_weryfikacji") {
      u.tekst(`Przepisy antysmogowe: ${d.przepisyWybranej.status === "niedozwolone" ? "UWAGA – urządzenie niedozwolone w Twoim regionie" : "do weryfikacji"}: ${d.przepisyWybranej.powod}.`, { rozmiar: 8.5, kolor: K.bursztyn, odstep: 2 });
    }
    if (z.zalecenia.length) {
      u.naglowek("Zalecane (do decyzji)");
      for (const b of z.zalecenia) u.wiersz(b.nazwa, `+ ${kwota(b.cena)}`, { pod: b.uwaga });
    }
    if (z.doWeryfikacji.length) {
      u.naglowek("Do weryfikacji przez instalatora");
      for (const w of z.doWeryfikacji) u.tekst(`• ${w}`, { rozmiar: 9.5 });
    }
    if (z.kominDoSprawdzenia.length) {
      u.naglowek("Wymagania kominowe producenta do sprawdzenia");
      for (const w of z.kominDoSprawdzenia) u.tekst(`• ${w}`, { rozmiar: 9.5 });
    }
    u.y -= 4;
    u.tekst(z.schemat ? `Schemat producenta: ${z.schemat.nazwa} (${z.schemat.zrodlo.dokument}${z.schemat.zrodlo.strona ? `, str. ${z.schemat.zrodlo.strona}` : ""}).` : "Brak zatwierdzonego schematu producenta dla tego układu – osprzęt dobierze instalator.", { rozmiar: 8.5, kolor: K.szary });
  }

  if (d.wynik.zalozenia.length) {
    u.naglowek("Co założyliśmy");
    for (const w of d.wynik.zalozenia) u.tekst(`• ${w}`, { rozmiar: 9 });
  }

  u.naglowek("Co dalej");
  u.tekst("Wyślij zapytanie na piecomat.pl – instalator z Twojego regionu sprawdzi dane domu i komina, potwierdzi zestaw i cenę.", { rozmiar: 10 });
  await dodajReklamePdf(doc, u, reklama);
  return doc.save();
}
