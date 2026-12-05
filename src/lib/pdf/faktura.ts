import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument, type PDFPage } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import type { Faktura } from "@/generated/prisma/client";
import { ETYKIETY_FAKTURY, type Nabywca, type PozycjaFaktury } from "@/lib/portfel/faktury";
import type { DaneSprzedawcy } from "@/lib/portfel/ustawienia";
import { zlote } from "@/lib/portfel/ustawienia";
import { K, M, t, Uklad } from "./wycena";

const dzien = (d: Date) => new Intl.DateTimeFormat("pl-PL", { dateStyle: "long", timeZone: "Europe/Warsaw" }).format(d);

/** PDF faktury (wizualizacja). Dokumentem źródłowym jest faktura w KSeF – na tym etapie atrapa. */
export async function pdfFaktury(f: Faktura): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const katalog = path.join(process.cwd(), "assets", "fonts");
  const [reg, bold] = await Promise.all([readFile(path.join(katalog, "DejaVuSans.ttf")), readFile(path.join(katalog, "DejaVuSans-Bold.ttf"))]);
  const fr = await doc.embedFont(reg, { subset: true });
  const fb = await doc.embedFont(bold, { subset: true });
  doc.setTitle(`Faktura ${f.numer ?? "robocza"} – Piecomat`);
  doc.setAuthor("Piecomat");
  doc.setLanguage("pl-PL");

  const atrapa = f.srodowiskoKsef !== "produkcja";
  const stopka = (p: PDFPage) => {
    if (atrapa) p.drawText(t("DOKUMENT TESTOWY – KSeF: atrapa, faktura nie ma mocy prawnej"), { x: M, y: M - 12, size: 7.5, font: fb, color: K.zar });
    if (f.demo) p.drawText(t("Płatność testowa (demo)"), { x: M, y: M - 24, size: 7.5, font: fr, color: K.szary });
  };
  const u = new Uklad(doc, fr, fb, stopka);
  const sp = f.sprzedawca as unknown as DaneSprzedawcy;
  const nb = f.nabywca as unknown as Nabywca;
  const pozycje = f.pozycje as unknown as PozycjaFaktury[];

  u.tekst(f.numer ? `Faktura VAT ${f.numer}` : "Faktura robocza (bez numeru)", { rozmiar: 18, bold: true });
  u.tekst(`Status: ${ETYKIETY_FAKTURY[f.status]}${f.numerKsef ? ` · numer KSeF: ${f.numerKsef}` : ""}`, { rozmiar: 9, kolor: K.szary });
  if (f.dataWystawienia) u.tekst(`Data wystawienia: ${dzien(f.dataWystawienia)}`, { rozmiar: 9, kolor: K.szary, odstep: 6 });

  u.naglowek("Sprzedawca");
  u.tekst(sp.nazwa || "do uzupełnienia");
  u.tekst(`NIP: ${sp.nip || "do uzupełnienia"}`);
  u.tekst(sp.adres || "adres do uzupełnienia");
  if (sp.rachunek) u.tekst(`Rachunek: ${sp.rachunek}`);

  u.naglowek("Nabywca");
  u.tekst(nb.nazwa);
  u.tekst(`NIP: ${nb.nip}`);
  u.tekst(nb.adres ?? "adres do uzupełnienia");

  u.naglowek("Pozycje");
  for (const p of pozycje) u.wiersz(`${p.nazwa}${p.ilosc !== 1 ? ` × ${p.ilosc}` : ""}`, `${zlote(p.bruttoGrosze)} brutto`);
  u.kreska(4);
  u.wiersz(`Netto`, zlote(f.nettoGrosze));
  u.wiersz(`VAT ${f.stawkaVatProc}%`, zlote(f.vatGrosze));
  u.wiersz("Razem brutto", zlote(f.bruttoGrosze), { bold: true });
  u.tekst("Zapłacono: przedpłata portfela.", { rozmiar: 9, kolor: K.szary });
  return doc.save();
}
