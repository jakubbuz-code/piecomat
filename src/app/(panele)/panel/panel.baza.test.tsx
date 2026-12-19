/** Ekrany panelu nadzoru z bazy renderują się (bez sesji – układ panelu sprawdza rolę osobno). */
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/sesja", () => ({ pobierzSesje: async () => null }));

const wlaczone = !!process.env.DATABASE_URL && process.env.POMIN_TESTY_BAZY !== "1";

describe.runIf(wlaczone)("panel nadzoru – ekrany z bazy", () => {
  it("producenci i licencje", async () => {
    const { default: Strona } = await import("./producenci/page");
    const html = renderToStaticMarkup(await Strona());
    expect(html).toContain("Grafiki produktów");
    expect(html).not.toContain("wersji pokazowej");
  });
  it("kategorie z przełącznikiem poziomu", async () => {
    const { default: Strona } = await import("./kategorie/page");
    const html = renderToStaticMarkup(await Strona());
    expect(html).toContain("Dodaj kategorię");
    expect(html).toContain("kociol-pellet");
  });
  it("produkty z bazy z formularzem dodawania", async () => {
    const { default: Strona } = await import("./produkty/page");
    const html = renderToStaticMarkup(await Strona({ searchParams: Promise.resolve({}) }));
    expect(html).toContain("Dodaj produkt");
  });
  it("kody pocztowe i regiony", async () => {
    const { default: Strona } = await import("./regiony/page");
    expect(renderToStaticMarkup(await Strona())).toContain("Import pliku kodów");
  });
  it("treści zgód i umowa (podgląd bez roli admina)", async () => {
    const { default: Strona } = await import("./tresci-prawne/page");
    const html = renderToStaticMarkup(await Strona());
    expect(html).toContain("Treści zgód i umowa instalatora");
    expect(html).toContain("Nowe wersje publikuje administrator");
  });
  it("zbiorcza lista do weryfikacji", async () => {
    const { default: Strona } = await import("./do-weryfikacji/page");
    const html = renderToStaticMarkup(await Strona());
    expect(html).toContain("Podsumowanie");
    expect(html).toContain("Współczynniki i założenia obliczeń");
  });
  it("pulpit nadzoru z bazy", async () => {
    const { default: Strona } = await import("./page");
    const html = renderToStaticMarkup(await Strona());
    expect(html).toContain("Bieżący stan serwisu");
    expect(html).not.toContain("dane pokazowe");
  });
});
