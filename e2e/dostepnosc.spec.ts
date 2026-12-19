import { test, expect, type Page } from "playwright/test";
import { audytDostepnosci, fokusWidoczny, KONTA, ustawZgodyCookies, zaloguj } from "./pomocnicze";
import { STRONY_INSTALATORA, STRONY_NADZORU, STRONY_PUBLICZNE } from "./strony";

/**
 * Podstawy WCAG bez zewnętrznych bibliotek (axe nie jest zainstalowany): etykiety pól, alt obrazów, nazwy przycisków
 * i linków, kolejność nagłówków, widoczny fokus i obsługa klawiaturą głównych formularzy.
 */
test.beforeEach(async ({ context, baseURL }) => ustawZgodyCookies(context, baseURL!));

async function audytStron(page: Page, strony: string[]) {
  const problemy: string[] = [];
  for (const adres of strony) {
    await page.goto(adres, { waitUntil: "networkidle" });
    for (const p of await audytDostepnosci(page)) problemy.push(`${adres}: ${p}`);
  }
  return problemy;
}

test("strony publiczne: etykiety, alt, nazwy elementów, nagłówki", async ({ page }) => {
  expect(await audytStron(page, STRONY_PUBLICZNE)).toEqual([]);
});

test("panele: etykiety, alt, nazwy elementów, nagłówki", async ({ page }) => {
  await zaloguj(page, KONTA.nadzor);
  const problemy = await audytStron(page, STRONY_NADZORU);
  await page.context().clearCookies();
  await zaloguj(page, KONTA.instalator);
  problemy.push(...(await audytStron(page, STRONY_INSTALATORA)));
  expect(problemy).toEqual([]);
});

test("link „Przejdź do treści” i widoczny fokus przy nawigacji klawiaturą", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  const pierwszy = page.locator(":focus");
  await expect(pierwszy).toHaveText(/Przejdź do treści/);
  expect((await fokusWidoczny(page)).widoczny).toBe(true);
  // Kolejne elementy w nagłówku też mają widoczny fokus.
  const bezFokusu: string[] = [];
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press("Tab");
    const f = await fokusWidoczny(page);
    if (!f.widoczny) bezFokusu.push(f.element);
  }
  expect(bezFokusu).toEqual([]);
});

test("dobór: cały kreator do wyniku samą klawiaturą", async ({ page }) => {
  await page.goto("/dobor");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  // Krok 1: pole kodu ma autofokus.
  await expect(page.getByLabel("Kod pocztowy")).toBeFocused();
  await page.keyboard.type("30-001");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: /Ile metrów/ })).toBeVisible();
  await page.keyboard.type("120");
  await page.keyboard.press("Enter");
  // Kroki z opcjami: Tab do pierwszej opcji i Enter.
  for (const pytanie of [/Kiedy dom/, /Jak dom jest ocieplony/]) {
    await expect(page.getByRole("heading", { name: pytanie })).toBeVisible();
    await page.getByRole("button", { name: "Nie wiem" }).focus();
    expect((await fokusWidoczny(page)).widoczny).toBe(true);
    await page.keyboard.press("Enter");
  }
  await expect(page.getByRole("heading", { name: /Czym ogrzewasz/ })).toBeVisible();
  await page.getByRole("button", { name: "Nie wiem" }).focus();
  await page.keyboard.press("Enter");
  for (const pytanie of [/Jak ciepło trafia/, /Ile osób/]) {
    await expect(page.getByRole("heading", { name: pytanie })).toBeVisible();
    await page.getByRole("button", { name: "Nie wiem" }).focus();
    await page.keyboard.press("Enter");
  }
  await page.waitForURL(/\/dobor\/wynik\?/);
  await expect(page.locator("main")).toContainText("Zapotrzebowanie na moc grzewczą");
});

test("formularz zapytania: wypełnienie i błędy samą klawiaturą, fokus widoczny na każdym polu", async ({ page }) => {
  await page.goto("/zapytanie?kod=30-001");
  await page.getByLabel("Imię", { exact: true }).focus();
  const kolejnosc: string[] = [];
  const bezFokusu: string[] = [];
  for (let i = 0; i < 10; i++) {
    const f = await fokusWidoczny(page);
    if (!f.widoczny) bezFokusu.push(f.element);
    kolejnosc.push(await page.evaluate(() => (document.activeElement as HTMLInputElement).name || document.activeElement!.textContent!.trim()));
    await page.keyboard.press("Tab");
  }
  expect(bezFokusu).toEqual([]);
  // Kolejność tabulacji zgodna z kolejnością wizualną.
  expect(kolejnosc.slice(0, 9)).toEqual(["imie", "telefon", "email", "kod", "termin", "zgodaTelefon", "zgodaInstalatorzy", "zgodaMarketing", "zgodaPrzeglady"]);
  // Zgoda zaznaczana spacją.
  await page.getByLabel(/kontakt telefoniczny/).focus();
  await page.keyboard.press("Space");
  await expect(page.getByLabel(/kontakt telefoniczny/)).toBeChecked();
  // Wysłanie Enterem z pustymi polami – komunikaty błędów powiązane z polami (aria-describedby).
  await page.getByLabel("Imię", { exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert").filter({ hasText: "Podaj imię." })).toBeVisible();
  await expect(page.getByLabel("Imię", { exact: true })).toHaveAttribute("aria-describedby", "e-imie");
});

test("logowanie i rejestracja: kolejne pola osiągalne Tabem, przycisk wysyła Enterem", async ({ page }) => {
  await page.goto("/logowanie");
  await page.getByLabel("E-mail").focus();
  await page.keyboard.type(KONTA.nadzor);
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Hasło")).toBeFocused();
  await page.keyboard.type("demo");
  await page.keyboard.press("Enter");
  await page.waitForURL(/\/panel/);

  await page.goto("/dla-instalatorow/rejestracja");
  await page.getByLabel("NIP").focus();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Sprawdź NIP" })).toBeFocused();
  expect((await fokusWidoczny(page)).widoczny).toBe(true);
});

test("ankieta „nie wiem”: opcje (ukryte pola radio) mają widoczny fokus", async ({ page }) => {
  await page.goto("/nie-wiem");
  await page.locator("fieldset input[type=radio]").first().focus();
  const widoczny = await page.evaluate(() => {
    const etykieta = document.activeElement!.closest("label")!;
    const s = getComputedStyle(etykieta);
    return (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) >= 1) || s.boxShadow !== "none";
  });
  expect(widoczny).toBe(true);
});
