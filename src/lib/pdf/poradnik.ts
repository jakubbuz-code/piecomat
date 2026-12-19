import "server-only";
import type { Poradnik } from "@/lib/tresci/poradniki";
import type { Inline } from "@/lib/tresci/mdx";
import { adresStrony } from "@/lib/email/serwer";
import { K } from "./wycena";
import { nowyPdf } from "./wspolne";

const tekstWiersza = (w: Inline[]) => w.map((e) => (e.typ === "link" ? `${e.t} (${e.href.startsWith("/") ? adresStrony() + e.href : e.href})` : e.t)).join("");

/** PDF poradnika (lead magnet, sekcja 13): ta sama treść co na stronie, z datą aktualizacji i statusem szkicu. */
export async function pdfPoradnika(p: Poradnik, teraz = new Date()): Promise<Uint8Array> {
  const { doc, u } = await nowyPdf({
    tytul: p.tytul, podtytul: `Data aktualizacji: ${p.aktualizacja}. Wygenerowano {data}.`,
    demo: false, teraz, opisStopki: "Poradnik wygenerowany",
  });
  if (/szkic/i.test(p.status)) u.tekst(`Status: ${p.status}. Treść informacyjna, bez kwot i liczb – wiążące zasady podaje operator programu.`, { rozmiar: 9, bold: true, kolor: K.bursztyn, odstep: 2 });
  u.tekst(p.opis, { rozmiar: 11, odstep: 6 });
  for (const b of p.bloki) {
    if (b.typ === "naglowek") u.naglowek(b.tekst);
    else if (b.typ === "akapit") u.tekst(tekstWiersza(b.tresc), { rozmiar: 10, odstep: 4 });
    else if (b.typ === "lista") for (const e of b.elementy) u.tekst(`• ${tekstWiersza(e)}`, { rozmiar: 10, odstep: 2 });
    else if (b.typ === "uwaga") u.tekst(b.tekst, { rozmiar: 9, kolor: K.szary, odstep: 4 });
    else u.tekst(`${b.tekst}: ${adresStrony()}${b.href}`, { rozmiar: 10, bold: true, kolor: K.zar, odstep: 4 });
  }
  u.naglowek("Dalej");
  u.tekst(`${p.cta.tekst}: ${adresStrony()}${p.cta.href}`, { rozmiar: 10, odstep: 4 });
  return doc.save();
}
