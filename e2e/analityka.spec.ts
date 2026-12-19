import { test, expect, type Page } from "playwright/test";
import { ustawZgodyCookies } from "./pomocnicze";

/**
 * Analityka strony: bez zgody statystycznej nic nie jest pobierane ani zbierane. Dostawca „brak” (domyślny) nic nie robi.
 * Pełny test zbierania zdarzeń wymaga serwera z ANALITYKA_DOSTAWCA=dziennik (lokalny dziennik w przeglądarce).
 */
const zdarzenia = (page: Page) => page.evaluate(() => (window as unknown as { pcmAnalityka?: { nazwa: string; sciezka?: string }[] }).pcmAnalityka ?? []);

test("bez zgody statystycznej analityka nie startuje (brak zapytania o dostawcę, brak zdarzeń)", async ({ page, context, baseURL }) => {
  await ustawZgodyCookies(context, baseURL!, { statystyczne: false });
  const zapytania: string[] = [];
  page.on("request", (r) => { if (r.url().includes("/api/analityka")) zapytania.push(r.url()); });
  await page.goto("/dobor");
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  expect(zapytania).toEqual([]);
  expect(await zdarzenia(page)).toEqual([]);
});

test("zgoda w banerze uruchamia analitykę wybranego dostawcy (domyślnie „brak” – zero zdarzeń)", async ({ page, request }) => {
  const { dostawca } = await (await request.get("/api/analityka")).json();
  await page.goto("/");
  await page.getByRole("dialog", { name: "Pliki cookies" }).getByRole("button", { name: "Ustawienia" }).click();
  await page.getByLabel(/Statystyczne/).check();
  await page.getByRole("button", { name: "Zapisz wybór" }).click();
  await page.goto("/dobor");
  await page.waitForLoadState("networkidle");
  const lista = await zdarzenia(page);
  if (dostawca === "brak") {
    expect(lista).toEqual([]);
    return;
  }
  // Dostawca „dziennik”: odsłona i start doboru (etap lejka z src/lib/sciezka), bez parametrów adresu.
  expect(lista.map((z) => z.nazwa)).toEqual(expect.arrayContaining(["odslona", "START_DOBORU"]));
  await page.goto("/strefa-klienta/demo?x=1");
  await page.waitForLoadState("networkidle");
  const sciezki = (await zdarzenia(page)).filter((z) => z.nazwa === "odslona").map((z) => z.sciezka);
  expect(sciezki).toContain("/strefa-klienta/[token]");
  expect(sciezki.every((s) => !s?.includes("?"))).toBe(true);
});
