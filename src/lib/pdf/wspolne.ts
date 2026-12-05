import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument, type PDFPage } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { marka } from "@/config/marka";
import { hex, K, M, t, Uklad } from "./wycena";

/** Nowy dokument PDF Piecomatu: czcionki z polskimi znakami, stopka (prywatna firma, data, oznaczenie demo) i logotyp. */
export async function nowyPdf(o: { tytul: string; podtytul: string; demo: boolean; teraz?: Date; opisStopki: string }) {
  const teraz = o.teraz ?? new Date();
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const katalog = path.join(process.cwd(), "assets", "fonts");
  const [reg, bold] = await Promise.all([readFile(path.join(katalog, "DejaVuSans.ttf")), readFile(path.join(katalog, "DejaVuSans-Bold.ttf"))]);
  const f = await doc.embedFont(reg, { subset: true });
  const fb = await doc.embedFont(bold, { subset: true });
  doc.setTitle(`${o.tytul} – Piecomat`);
  doc.setAuthor("Piecomat");
  doc.setLanguage("pl-PL");
  doc.setCreationDate(teraz);
  const data = new Intl.DateTimeFormat("pl-PL", { dateStyle: "long", timeZone: "Europe/Warsaw" }).format(teraz);
  const stopka = (p: PDFPage) => {
    p.drawText(t(`Piecomat to serwis prywatnej firmy, niezwiązany z programem rządowym ani NFOŚiGW. ${o.opisStopki} z ${data}.`), { x: M, y: M - 24, size: 7.5, font: f, color: K.szary });
    if (o.demo) p.drawText("DANE POKAZOWE (DEMO) – to nie jest prawdziwa oferta", { x: M, y: M - 12, size: 7.5, font: fb, color: K.zar });
  };
  const u = new Uklad(doc, f, fb, stopka);
  const s = u.strona;
  s.drawRectangle({ x: M, y: u.y - 26, width: 26, height: 26, color: K.granat });
  s.drawCircle({ x: M + 13, y: u.y - 13, size: 7, borderColor: hex(marka.kolory.plomien), borderWidth: 2 });
  s.drawText("pieco", { x: M + 34, y: u.y - 20, size: 20, font: fb, color: K.granat });
  s.drawText("mat", { x: M + 34 + fb.widthOfTextAtSize("pieco", 20), y: u.y - 20, size: 20, font: fb, color: K.zar });
  u.wPrawo("Dobierz. Policz. Ogrzej.", u.y - 6, { rozmiar: 9, kolor: K.szary });
  u.y -= 44;
  u.tekst(o.tytul, { rozmiar: 18, bold: true });
  u.tekst(o.podtytul.replace("{data}", data), { rozmiar: 9, kolor: K.szary, odstep: 4 });
  return { doc, u, data };
}
