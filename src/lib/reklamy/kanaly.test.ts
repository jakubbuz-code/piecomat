/** Sloty „email-sekcja” i „pdf-sekcja” (15g): oznaczenie, osobne miejsce, tylko zaakceptowane kampanie. */
import { describe, expect, it, vi } from "vitest";
import { PDFDocument } from "pdf-lib";

vi.mock("server-only", () => ({}));

const { sekcjaEmaila } = await import("./kanaly");
const { nowyPdf } = await import("@/lib/pdf/wspolne");
const { dodajReklamePdf } = await import("@/lib/pdf/reklama");
const { SLOTY } = await import("./sloty");

describe("reklamy w e-mailu i PDF – bez bazy", () => {
  it("sekcja e-maila jest oznaczona i oddzielona od treści", () => {
    const s = sekcjaEmaila({ oznaczenie: "Reklama", reklamodawca: "Firma\nX", tytul: "Tytuł", tekst: null, link: "https://x.pl/api/reklamy/klik/1", demo: true });
    expect(s.startsWith("\n\n")).toBe(true);
    expect(s).toContain("REKLAMA (DEMO)");
    expect(s).toContain("Firma X: Tytuł");
    expect(s).toContain("nie ma wpływu");
  });

  it("PDF: reklama dokłada osobną ostatnią stronę, brak reklamy – brak strony", async () => {
    const bez = await nowyPdf({ tytul: "T", podtytul: "", demo: false, opisStopki: "Test" });
    await dodajReklamePdf(bez.doc, bez.u, null);
    expect(bez.doc.getPageCount()).toBe(1);
    const z = await nowyPdf({ tytul: "T", podtytul: "", demo: false, opisStopki: "Test" });
    await dodajReklamePdf(z.doc, z.u, { oznaczenie: "Reklama", reklamodawca: "R", tytul: "Oferta", tekst: "Opis", link: "https://x.pl/k", demo: false, obraz: { typ: "image/png", bajty: new Uint8Array([1, 2, 3]) }, szerokosc: 500, wysokosc: 120 });
    const zapis = await PDFDocument.load(await z.doc.save());
    expect(zapis.getPageCount()).toBe(2); // uszkodzona kreacja nie psuje PDF
  });

  it("sloty e-mail i PDF są osadzone", () => {
    expect(SLOTY["email-sekcja"].osadzony).toBe(true);
    expect(SLOTY["pdf-sekcja"].osadzony).toBe(true);
    expect(SLOTY["email-sekcja"].oznaczenie).toBe("Reklama");
  });
});
// Część bazodanowa (moduł reklam włączany/wyłączany) – w baza.test.ts, żeby nie ścigać się o flagę modułu.
