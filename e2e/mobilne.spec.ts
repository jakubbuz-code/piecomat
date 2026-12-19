import { test, expect } from "playwright/test";
import { elementyPozaEkranem, KONTA, ustawZgodyCookies, zaloguj } from "./pomocnicze";
import { STRONY_INSTALATORA, STRONY_NADZORU, STRONY_PUBLICZNE } from "./strony";

/**
 * Telefon 390×844: brak poziomego przewijania i ucinania treści. Opcjonalnie zrzuty ekranu do katalogu
 * E2E_ZRZUTY (np. /tmp/zrzuty) – pliki zrzutów nie trafiają do repozytorium.
 */
test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });

const ZRZUTY = process.env.E2E_ZRZUTY;
const nazwaPliku = (prefiks: string, adres: string) => `${ZRZUTY}/${prefiks}${adres.replace(/[/?&=]+/g, "_").slice(0, 80) || "_"}.png`;

test("strony publiczne: brak poziomego przewijania na telefonie", async ({ page, context, baseURL }) => {
  await ustawZgodyCookies(context, baseURL!);
  const problemy: string[] = [];
  for (const adres of STRONY_PUBLICZNE) {
    await page.goto(adres, { waitUntil: "networkidle" });
    const poza = await elementyPozaEkranem(page);
    if (poza.length) problemy.push(`${adres}: ${poza.join("; ")}`);
    if (ZRZUTY) await page.screenshot({ path: nazwaPliku("pub", adres), fullPage: true });
  }
  expect(problemy).toEqual([]);
});

test("baner cookies na telefonie mieści się na ekranie i ma duże przyciski", async ({ page }) => {
  await page.goto("/");
  const baner = page.getByRole("dialog", { name: "Pliki cookies" });
  await expect(baner).toBeVisible();
  expect(await elementyPozaEkranem(page)).toEqual([]);
  for (const przycisk of await baner.getByRole("button").all()) {
    const r = await przycisk.boundingBox();
    expect(r!.height).toBeGreaterThanOrEqual(44);
  }
});

test("menu panelu na telefonie: rozwijane i bez poziomego przewijania stron", async ({ page, context, baseURL }) => {
  await ustawZgodyCookies(context, baseURL!);
  await zaloguj(page, KONTA.nadzor);
  const problemy: string[] = [];
  for (const adres of STRONY_NADZORU) {
    await page.goto(adres, { waitUntil: "networkidle" });
    const poza = await elementyPozaEkranem(page);
    if (poza.length) problemy.push(`${adres}: ${poza.join("; ")}`);
    if (ZRZUTY) await page.screenshot({ path: nazwaPliku("nadzor", adres), fullPage: true });
  }
  await page.getByLabel("Menu panelu").click();
  await expect(page.getByRole("navigation", { name: "Panel nadzoru" }).getByRole("link", { name: "Raporty" })).toBeVisible();
  expect(await elementyPozaEkranem(page)).toEqual([]);

  await page.context().clearCookies();
  await ustawZgodyCookies(context, baseURL!);
  await zaloguj(page, KONTA.instalator);
  for (const adres of STRONY_INSTALATORA) {
    await page.goto(adres, { waitUntil: "networkidle" });
    const poza = await elementyPozaEkranem(page);
    if (poza.length) problemy.push(`${adres}: ${poza.join("; ")}`);
    if (ZRZUTY) await page.screenshot({ path: nazwaPliku("instalator", adres), fullPage: true });
  }
  expect(problemy).toEqual([]);
});
