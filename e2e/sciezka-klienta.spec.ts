import { test, expect } from "playwright/test";
import { KONTA, linkStrefyKlienta, losowyTelefon, wyslijZapytanie, oczekujStronyBezBledu, ustawZgodyCookies, zaloguj, zamknijBaze, zapytanieZBazy, zbierajBledy } from "./pomocnicze";

/**
 * Ścieżka klienta: strona główna → dobór → wynik → zapytanie ze zgodami → strefa klienta,
 * a potem instalator przyjmuje zapytanie i klient widzi zmianę statusu.
 */
test.describe.configure({ mode: "serial" });
test.afterAll(zamknijBaze);

let numer = "";

test("klient: od strony głównej przez dobór i wynik do zapytania i strefy klienta", async ({ page, context, baseURL }) => {
  await ustawZgodyCookies(context, baseURL!);
  const bledy = zbierajBledy(page);

  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Dobierz ogrzewanie");
  await page.getByLabel("Kod pocztowy", { exact: true }).fill("30-001");
  await page.getByLabel("Metraż (m²)").fill("140");
  await page.getByLabel("Rok budowy").selectOption({ label: "1996–2008" });
  await page.getByRole("button", { name: "Dobierz ogrzewanie" }).click();

  // Kreator zaczyna od 4. pytania (kod, metraż i rok podane na stronie głównej) i pokazuje postęp.
  await page.waitForURL(/\/dobor\?/);
  await expect(page.getByRole("progressbar")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Jak dom jest ocieplony?" })).toBeVisible();
  await page.getByRole("button", { name: /^Częściowo/ }).click();
  await expect(page.getByRole("heading", { name: /Czym ogrzewasz teraz/ })).toBeVisible();
  await page.getByRole("button", { name: "Nie wiem" }).click();
  await page.getByRole("button", { name: "Grzejniki" }).click();
  await page.getByRole("button", { name: "4", exact: true }).click();

  // Wynik: szacunek z zastrzeżeniem, braki danych jako „do weryfikacji”, zestaw i instalator.
  await page.waitForURL(/\/dobor\/wynik\?/);
  await oczekujStronyBezBledu(page);
  const main = page.locator("main");
  await expect(main).toContainText("Zapotrzebowanie na moc grzewczą");
  await expect(main).toContainText("do weryfikacji");
  await expect(main).toContainText("Wiążąca cena po weryfikacji instalatora");
  await expect(main).toContainText("Rekomendowany instalator", { ignoreCase: true });
  for (const wersja of ["Budżet", "Średnia", "Premium"]) await expect(main.getByRole("link", { name: wersja, exact: true })).toBeVisible();

  await main.getByRole("link", { name: "Zamów wycenę od instalatora" }).first().click();
  await page.waitForURL(/\/zapytanie\?/);
  await oczekujStronyBezBledu(page);

  // Zgody domyślnie niezaznaczone; bez wymaganych zgód zapytanie nie przechodzi.
  for (const zgoda of await page.locator('input[type="checkbox"][name^="zgoda"]').all()) await expect(zgoda).not.toBeChecked();
  await page.getByLabel("Imię", { exact: true }).fill("Test E2E");
  await page.getByLabel("Telefon", { exact: true }).fill(losowyTelefon());
  await expect(page.getByLabel("Kod pocztowy", { exact: true })).toHaveValue("30-001");
  await page.getByLabel("Termin inwestycji").selectOption("w_sezonie");
  await page.getByRole("button", { name: "Wyślij zapytanie" }).click();
  await expect(page.getByText("Zgoda na kontakt telefoniczny jest wymagana")).toBeVisible();
  await expect(page.getByText("Zgoda na przekazanie zapytania instalatorom jest wymagana")).toBeVisible();

  await page.getByLabel(/kontakt telefoniczny w sprawie mojego zapytania/).check();
  await page.getByLabel(/przekazanie mojego zapytania instalatorom/).check();
  await wyslijZapytanie(page);

  await expect(page.getByRole("heading", { level: 1 })).toContainText("Dziękujemy");
  numer = (await page.locator("p.font-naglowek").first().innerText()).trim();
  expect(numer).toMatch(/^PCM-\d{4}-\d+/);

  // Zapytanie zapisane, przydzielone instalatorowi z powiatu (Kraków → Demo Instal Kraków).
  const z = await zapytanieZBazy(numer);
  expect(z, "zapytanie zapisane w bazie").not.toBeNull();
  expect(z!.instalatorId).toBe("i1");

  // Strefa klienta przez link (bez logowania).
  await page.goto(await linkStrefyKlienta(numer));
  await oczekujStronyBezBledu(page);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(numer);
  await expect(page.locator("main")).toContainText("Status zapytania");
  expect(bledy).toEqual([]);
});

test("instalator: przyjmuje zapytanie z formularza, klient widzi zmianę w strefie", async ({ page, context, baseURL }) => {
  test.skip(!numer, "brak zapytania z poprzedniego testu");
  await ustawZgodyCookies(context, baseURL!);
  await zaloguj(page, KONTA.instalator);
  await expect(page).toHaveURL(/\/instalator/);
  await expect(page.getByRole("link", { name: numer })).toBeVisible();
  await page.getByRole("link", { name: numer }).click();
  await oczekujStronyBezBledu(page);
  await page.getByRole("button", { name: "Przyjmij zapytanie" }).click();
  await expect.poll(async () => (await zapytanieZBazy(numer))?.status, { timeout: 20_000 }).toBe("PRZYJETE");
  await page.reload();
  await expect(page.locator("main")).toContainText("Przyjęte");

  const klient = await context.browser()!.newContext({ baseURL });
  const strona = await klient.newPage();
  await strona.goto(await linkStrefyKlienta(numer));
  await expect(strona.locator("main")).toContainText(/przyjęt/i);
  await klient.close();
});
