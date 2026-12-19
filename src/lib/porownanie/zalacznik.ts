import "server-only";
import { db } from "@/lib/db";
import { zapiszSprawdzony } from "@/lib/pliki/serwer";
import { pdfPorownania } from "@/lib/pdf/porownanie";
import { porownanieZParametrow } from "./serwer";

/**
 * Załącznik do zapytania (sekcja 8a): PDF porównania źródeł ciepła z tymi samymi założeniami, które widział klient.
 * Plik generuje system, więc od razu ma status zielony (widoczny dla przydzielonego instalatora i nadzoru).
 * Błąd generowania nie blokuje zapytania – tylko wpis w logu.
 */
export async function dolaczPorownanie(zapytanieId: string, parametry: Record<string, string>, teraz = new Date()): Promise<string | null> {
  try {
    const bajty = await pdfPorownania(await porownanieZParametrow(parametry, teraz), teraz);
    const { id } = await zapiszSprawdzony({ plik: { nazwa: `porownanie-zrodel-ciepla-${teraz.toISOString().slice(0, 10)}.pdf`, bajty, typ: "application/pdf" }, rodzaj: "porownanie", zapytanieId });
    await db().plik.update({ where: { id }, data: { status: "ZIELONY", sprawdzil: "system (porównanie z serwisu)", sprawdzono: teraz } });
    return id;
  } catch (e) {
    console.error("Porównanie źródeł: nie udało się dołączyć PDF do zapytania", e);
    return null;
  }
}
