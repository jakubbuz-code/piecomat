import { test, expect } from "playwright/test";
import { oczekujStronyBezBledu, ustawZgodyCookies, zbierajBledy } from "./pomocnicze";

test.beforeEach(async ({ context, baseURL }) => ustawZgodyCookies(context, baseURL!));

test("porównywarka urządzeń: lista z filtrami i porównanie 2 urządzeń obok siebie", async ({ page }) => {
  const bledy = zbierajBledy(page);
  await page.goto("/porownaj");
  await oczekujStronyBezBledu(page);
  await page.getByRole("link", { name: /Kotły na pellet/ }).first().click();
  await page.waitForURL(/\/porownaj\/kociol-pellet/);
  await oczekujStronyBezBledu(page);

  // Filtry przez formularz GET.
  await page.getByLabel("Kod pocztowy (cena z montażem)").fill("30-001");
  await page.getByRole("button", { name: "Zastosuj" }).click();
  await page.waitForURL(/kod=30-001/);

  const pola = page.getByRole("checkbox", { name: /porównaj/ });
  expect(await pola.count()).toBeGreaterThanOrEqual(2);
  await pola.nth(0).check();
  await pola.nth(1).check();
  await expect(page.getByText(/Wybrano 2 z \d do porównania/)).toBeVisible();
  const porownanie = page.locator("#porownanie");
  await expect(porownanie.getByRole("heading", { name: /Porównanie \(2 z \d\)/ })).toBeVisible();
  await expect(porownanie.getByRole("table")).toBeVisible();
  // Brak wartości nigdy nie jest liczbą wymyśloną – pokazujemy „brak danych”.
  await expect(porownanie).toContainText("brak danych");
  expect(bledy).toEqual([]);
});

test("porównanie źródeł ciepła dla domu klienta z wykresem kosztu w czasie", async ({ page }) => {
  const bledy = zbierajBledy(page);
  await page.goto("/porownaj/zrodla-ciepla?kod=30-001&metraz=140&rok=1996-2008");
  await oczekujStronyBezBledu(page);
  await expect(page.getByRole("heading", { name: /Koszty w skrócie/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Koszt łączny w czasie/ })).toBeVisible();
  await expect(page.locator(".recharts-wrapper, svg.recharts-surface").first()).toBeVisible();
  await page.getByLabel("Horyzont (lata, 1–30)").fill("20");
  await page.getByRole("button", { name: "Przelicz" }).click();
  await page.waitForURL(/lata=20/);
  await oczekujStronyBezBledu(page);
  expect(bledy).toEqual([]);
});

test("kalkulator wyceny: urządzenie, pozycje montażu i wskazanie użytego cennika", async ({ page }) => {
  const bledy = zbierajBledy(page);
  await page.goto("/kalkulator");
  await oczekujStronyBezBledu(page);
  await page.getByLabel("Kod pocztowy").fill("30-001");
  const urzadzenie = page.getByLabel("Urządzenie");
  const opcje = await urzadzenie.locator("option").evaluateAll((o) => o.map((x) => (x as HTMLOptionElement).value).filter(Boolean));
  expect(opcje.length).toBeGreaterThan(0);
  await urzadzenie.selectOption(opcje.includes("demotherm-pellet-16") ? "demotherm-pellet-16" : opcje[0]);
  await page.getByRole("button", { name: "Zastosuj" }).click();
  await page.waitForURL(/produkt=/);
  await oczekujStronyBezBledu(page);
  const main = page.locator("main");
  await expect(main.getByRole("heading", { name: "Wycena pozycja po pozycji" })).toBeVisible();
  // Kalkulator pokazuje, czyj cennik użył (kryterium akceptacji z sekcji 19).
  await expect(main.getByText(/^cennik: /).first()).toBeVisible();
  await expect(main).toContainText(/Wiążąca cena po weryfikacji instalatora|szacunek/i);
  // Odznaczenie pozycji montażu przelicza wycenę w przeglądarce.
  const suma = async () => (await main.innerText()).match(/Razem[^\n]*\n?[^\n]*?([\d\s ]+zł)/)?.[1] ?? "";
  const przed = await suma();
  await main.getByLabel("Uruchomienie").uncheck();
  await expect.poll(suma).not.toBe(przed);
  await expect(main.getByRole("link", { name: "Wyślij do instalatora" })).toHaveAttribute("href", /\/zapytanie\?/);
  expect(bledy).toEqual([]);
});

test("ankieta „nie wiem, co wybrać” prowadzi do rekomendowanych kategorii", async ({ page }) => {
  await page.goto("/nie-wiem");
  await oczekujStronyBezBledu(page);
  // Odpowiadamy na każde pytanie pierwszą opcją (pola radio są ukryte wizualnie – klikamy etykiety).
  const pokaz = page.getByRole("button", { name: "Pokaż rekomendacje" });
  await expect(pokaz).toBeDisabled();
  for (const grupa of await page.locator("fieldset").all()) await grupa.locator("label").first().click();
  await pokaz.click();
  await expect(page.getByRole("heading", { name: "Warto sprawdzić" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Porównaj urządzenia" }).first()).toBeVisible();
});
