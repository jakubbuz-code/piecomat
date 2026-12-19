import "server-only";
import { bazaDostepna, db } from "@/lib/db";
import { adresStrony } from "@/lib/email/serwer";
import { czytajZDysku } from "@/lib/pliki/katalog";
import type { ReklamaPdf } from "@/lib/pdf/reklama";
import { kampaniaPubliczna, reklamaDlaSlotu } from "./baza";
import type { Kontekst } from "./wybor";

/**
 * Reklamy poza stroną (15g): sekcja w e-mailu i w PDF. Ta sama selekcja co na stronie – tylko aktywne,
 * zaakceptowane kampanie z zieloną kreacją; brak kampanii albo błąd = brak sekcji.
 * Bez zliczania wyświetleń (e-mail i PDF nie mają zgody cookies) – kliknięcia liczy trasa /api/reklamy/klik.
 */
export async function reklamaDoEmaila(kontekst: Kontekst = {}, teraz = new Date()): Promise<string | null> {
  if (!bazaDostepna()) return null;
  try {
    const r = await reklamaDlaSlotu(db(), "email-sekcja", kontekst, teraz);
    if (!r) return null;
    return sekcjaEmaila({ ...r, link: `${adresStrony()}/api/reklamy/klik/${r.id}` });
  } catch (e) {
    console.error("Reklama w e-mailu:", e instanceof Error ? e.message : e);
    return null;
  }
}

export function sekcjaEmaila(r: { oznaczenie: string; reklamodawca: string; tytul: string; tekst: string | null; link: string; demo: boolean }): string {
  const linia = (s: string) => s.replace(/[\r\n]+/g, " ").trim();
  return [
    "",
    "",
    `────────── ${r.oznaczenie.toUpperCase()}${r.demo ? " (DEMO)" : ""} ──────────`,
    `${linia(r.reklamodawca)}: ${linia(r.tytul)}`,
    ...(r.tekst ? [linia(r.tekst)] : []),
    r.link,
    "Reklama nie ma wpływu na treść tej wiadomości ani na wyniki doboru.",
  ].join("\n");
}

export async function reklamaDoPdf(kontekst: Kontekst = {}, teraz = new Date()): Promise<ReklamaPdf | null> {
  if (!bazaDostepna()) return null;
  try {
    const r = await reklamaDlaSlotu(db(), "pdf-sekcja", kontekst, teraz);
    if (!r) return null;
    const k = await kampaniaPubliczna(db(), r.id, teraz);
    let obraz: ReklamaPdf["obraz"] = null;
    if (k?.kreacja) { try { obraz = { typ: k.kreacja.typ, bajty: new Uint8Array(await czytajZDysku(k.kreacja.klucz)) }; } catch { obraz = null; } }
    return { oznaczenie: r.oznaczenie, reklamodawca: r.reklamodawca, tytul: r.tytul, tekst: r.tekst, link: `${adresStrony()}/api/reklamy/klik/${r.id}`, demo: r.demo, obraz, szerokosc: r.szerokosc, wysokosc: r.wysokosc };
  } catch (e) {
    console.error("Reklama w PDF:", e instanceof Error ? e.message : e);
    return null;
  }
}
