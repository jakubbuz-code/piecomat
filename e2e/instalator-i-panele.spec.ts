import { test, expect, type Page } from "playwright/test";
import { KONTA, losowyNip, losowyTelefon, oczekujStronyBezBledu, ustawZgodyCookies, zaloguj, zbierajBledy } from "./pomocnicze";

test.beforeEach(async ({ context, baseURL }) => ustawZgodyCookies(context, baseURL!));

/** Minimalny poprawny plik PDF (sygnatura %PDF) – serwer sprawdza typ po pierwszych bajtach. */
const PDF = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n");

test("rejestracja instalatora: walidacja i przyjęcie zgłoszenia", async ({ page }) => {
  const bledy = zbierajBledy(page);
  await page.goto("/dla-instalatorow/rejestracja");
  await oczekujStronyBezBledu(page);

  // Pusty formularz – przeglądarka zatrzymuje wysyłkę na pierwszym wymaganym polu, zgłoszenie nie wychodzi.
  await page.getByRole("button", { name: "Wyślij zgłoszenie" }).click();
  expect(await page.getByLabel("NIP").evaluate((el) => (el as HTMLInputElement).validity.valid)).toBe(false);
  await expect(page.getByRole("heading", { name: /Zgłoszenie przyjęte/ })).toHaveCount(0);

  const znacznik = Date.now().toString(36);
  await page.getByLabel("NIP").fill(losowyNip());
  await page.getByLabel("Nazwa firmy").fill(`Instal E2E ${znacznik}`);
  await page.getByLabel("Adres siedziby").fill("ul. Testowa 1, 30-001 Kraków");
  await page.getByLabel("małopolskie").check();
  await page.getByLabel("Kotły na pellet").check();
  await page.getByLabel("Polisa OC (PDF, JPG lub PNG, do 4 MB)").setInputFiles({ name: "oc.pdf", mimeType: "application/pdf", buffer: PDF });
  await page.locator("#oc-data").fill("2027-12-31");
  await page.getByLabel("Imię i nazwisko").fill("Jan Testowy");
  await page.getByLabel("Telefon").fill(losowyTelefon());
  await page.getByLabel("E-mail").fill(`e2e-${znacznik}@example.com`);
  await page.getByLabel(/Akceptuję umowę z Piecomatem/).check();
  await page.getByRole("button", { name: "Wyślij zgłoszenie" }).click();
  await expect(page.getByRole("heading", { name: /Zgłoszenie przyjęte/ })).toBeVisible();
  expect(bledy).toEqual([]);
});

/** Każda pozycja menu panelu zwraca stronę bez błędu (status < 400, nagłówek h1, brak ekranu błędu i wyjątków JS). */
async function sprawdzMenu(page: Page, nazwaMenu: string) {
  const bledy = zbierajBledy(page);
  const linki = await page.locator(`aside nav[aria-label="${nazwaMenu}"] a`).evaluateAll((a) => a.map((x) => x.getAttribute("href")!));
  expect(linki.length).toBeGreaterThan(3);
  const problemy: string[] = [];
  for (const href of linki) {
    const odp = await page.goto(href);
    const status = odp?.status() ?? 0;
    if (status >= 400) { problemy.push(`${href}: HTTP ${status}`); continue; }
    try {
      await oczekujStronyBezBledu(page);
    } catch (e) {
      problemy.push(`${href}: ${(e as Error).message.split("\n")[0]}`);
    }
    if (bledy.length) problemy.push(`${href}: wyjątek JS ${bledy.splice(0).join(" | ")}`);
  }
  expect(problemy).toEqual([]);
  return linki;
}

test("panel nadzoru: logowanie demo i każda pozycja menu bez błędu", async ({ page }) => {
  await zaloguj(page, KONTA.nadzor);
  await expect(page).toHaveURL(/\/panel/);
  const linki = await sprawdzMenu(page, "Panel nadzoru");
  expect(linki).toContain("/panel/schematy");
});

test("panel admina: logowanie demo i każda pozycja menu bez błędu", async ({ page }) => {
  await zaloguj(page, KONTA.admin);
  await page.goto("/panel");
  await sprawdzMenu(page, "Panel nadzoru");
});

test("panel instalatora: logowanie demo i każda pozycja menu bez błędu", async ({ page }) => {
  await zaloguj(page, KONTA.instalator);
  await expect(page).toHaveURL(/\/instalator/);
  await sprawdzMenu(page, "Panel instalatora");
});

test("role: instalator nie wejdzie do panelu nadzoru, gość do żadnego panelu", async ({ page }) => {
  await page.goto("/panel");
  await expect(page).toHaveURL(/\/logowanie/);
  await page.goto("/instalator");
  await expect(page).toHaveURL(/\/logowanie/);
  await zaloguj(page, KONTA.instalator);
  await page.goto("/panel/zapytania");
  expect(new URL(page.url()).pathname.startsWith("/panel")).toBe(false);
});

test("logowanie: złe hasło daje komunikat, bez wpuszczenia do panelu", async ({ page }) => {
  await page.goto("/logowanie");
  await page.getByLabel("E-mail").fill(KONTA.nadzor);
  await page.getByLabel("Hasło").fill("zle-haslo");
  await page.getByRole("button", { name: "Zaloguj się" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page).toHaveURL(/\/logowanie/);
});

test("formularz panelu: po błędzie walidacji wybory list i wpisany tekst zostają (bez resetu React 19)", async ({ page }) => {
  const bledy = zbierajBledy(page);
  await zaloguj(page, KONTA.nadzor);
  await page.goto("/panel/przydzialy");
  const firma = page.locator("#instalatorId");
  const woj = page.locator("#wojewodztwoId");
  await firma.selectOption({ index: 1 });
  await woj.selectOption({ index: 1 });
  const wybranaFirma = await firma.inputValue();
  const wybraneWoj = await woj.inputValue();
  // Niepoprawna nazwa powiatu – walidacja po stronie serwera.
  await page.locator("#powiat").fill("powiat 123");
  await page.getByRole("button", { name: "Dodaj" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Nazwa powiatu" })).toBeVisible();
  await expect(firma).toHaveValue(wybranaFirma);
  await expect(woj).toHaveValue(wybraneWoj);
  await expect(page.locator("#powiat")).toHaveValue("powiat 123");
  expect(bledy).toEqual([]);
});
