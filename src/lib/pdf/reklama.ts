import type { PDFDocument } from "pdf-lib";
import { K, M, t, type Uklad } from "./wycena";

/** Reklama w PDF (slot „pdf-sekcja”, 15g): dane gotowe do narysowania – moduł PDF nie wybiera kampanii. */
export interface ReklamaPdf {
  oznaczenie: "Reklama" | "Partner";
  reklamodawca: string;
  tytul: string;
  tekst: string | null;
  link: string;
  demo: boolean;
  obraz: { typ: string; bajty: Uint8Array } | null;
  szerokosc: number;
  wysokosc: number;
}

/**
 * Ostatnia, osobna strona PDF – poza wyceną i porównaniem, z wyraźnym oznaczeniem.
 * Brak reklamy = brak strony (dokument wygląda tak samo jak bez modułu reklam).
 */
export async function dodajReklamePdf(doc: PDFDocument, u: Uklad, r: ReklamaPdf | null | undefined) {
  if (!r) return;
  u.nowa();
  u.tekst(`${r.oznaczenie.toUpperCase()}${r.demo ? " (DEMO)" : ""}`, { rozmiar: 9, bold: true, kolor: K.szary, odstep: 2 });
  u.tekst(`Treść reklamodawcy: ${r.reklamodawca}. Reklama nie ma wpływu na dobór, wycenę ani wybór instalatora.`, { rozmiar: 8, kolor: K.szary, odstep: 8 });
  if (r.obraz && (r.obraz.typ === "image/png" || r.obraz.typ === "image/jpeg")) {
    try {
      const img = r.obraz.typ === "image/png" ? await doc.embedPng(r.obraz.bajty) : await doc.embedJpg(r.obraz.bajty);
      const szer = Math.min(r.szerokosc, u.strona.getWidth() - 2 * M);
      const wys = szer * (img.height / img.width);
      u.miejsce(wys + 10);
      u.strona.drawImage(img, { x: M, y: u.y - wys, width: szer, height: wys });
      u.y -= wys + 10;
    } catch { /* uszkodzona kreacja – sam tekst */ }
  }
  u.tekst(r.tytul, { rozmiar: 12, bold: true, odstep: 2 });
  if (r.tekst) u.tekst(r.tekst, { rozmiar: 10, odstep: 4 });
  u.tekst(t(r.link), { rozmiar: 9, kolor: K.zar });
}
