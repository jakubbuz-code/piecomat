import { test, expect } from "playwright/test";
import { KONTA, losowyTelefon, oczekujStronyBezBledu, ustawZgodyCookies, wyslijZapytanie, zaloguj, zamknijBaze, zapytanieZBazy } from "./pomocnicze";
import { WYNIK } from "./strony";

/** Kryteria akceptacji z sekcji 19 sprawdzalne w przeglądarce. */
test.beforeEach(async ({ context, baseURL }) => ustawZgodyCookies(context, baseURL!));
test.afterAll(zamknijBaze);

test("brak wartości → „do weryfikacji” / „wycena po kontakcie”, nigdy wymyślona liczba (karta produktu bez danych)", async ({ page }) => {
  // Produkt z seeda (sekcja 5c): tylko nazwa, bez parametrów i ceny.
  await page.goto("/produkty/defro-smart-ekopell-16");
  await oczekujStronyBezBledu(page);
  const main = page.locator("main");
  await expect(main).toContainText("do weryfikacji");
  await expect(main).toContainText("wycena po kontakcie");
  await expect(main).not.toContainText(/od\s+[\d\s ]+zł/);
  // Parametry bez wartości pokazują „brak danych” zamiast liczby.
  await expect(main).toContainText("brak danych");
});

test("wynik doboru: dotacja bez reguł = „do weryfikacji”, do zapłaty = „wycena po kontakcie”, każda kwota jako szacunek", async ({ page }) => {
  await page.goto(WYNIK);
  const main = page.locator("main");
  await expect(main).toContainText(/Szacunek dotacji\s*do weryfikacji/);
  await expect(main).toContainText(/Do zapłaty po dotacji\*?\s*wycena po kontakcie/i);
  await expect(main).toContainText("Wiążąca cena po weryfikacji instalatora");
  // Elementy kominowe „musi” trafiają do zestawu automatycznie.
  await expect(main).toContainText(/Elementy kominowe wymagane przez producenta/i);
  // Grafika schematu bez zielonego statusu licencji nie jest wyświetlana – tylko odnośnik do dokumentu producenta.
  await expect(main).toContainText("Grafika niedostępna");
});

test("niezatwierdzony (wycofany) schemat producenta nie jest używany w doborze", async ({ page, browser, baseURL }) => {
  const NAZWA = /Kocioł pellet \+ zawór 4D/;
  const klient = await browser.newContext({ baseURL });
  await ustawZgodyCookies(klient, baseURL!);
  const wynik = await klient.newPage();
  await wynik.goto(WYNIK);
  await expect(wynik.locator("main")).toContainText("wg schematu");
  await expect(wynik.locator("main")).toContainText(NAZWA);

  await zaloguj(page, KONTA.nadzor);
  await page.goto("/panel/schematy");
  page.on("dialog", (d) => d.accept());
  const karta = page.locator("li.karta").filter({ has: page.getByRole("heading", { name: NAZWA }) });
  await expect(karta).toHaveCount(1);
  await karta.getByRole("button", { name: "Wycofaj" }).click();
  await expect(karta.getByRole("button", { name: "Zatwierdź" })).toBeVisible();
  try {
    await wynik.reload();
    await expect(wynik.locator("main")).not.toContainText(NAZWA);
    await expect(wynik.locator("main")).not.toContainText("wg schematu");
  } finally {
    // Przywrócenie stanu: ponowne zatwierdzenie przez nadzór.
    await karta.getByRole("button", { name: "Zatwierdź" }).click();
    await expect(karta.getByRole("button", { name: "Wycofaj" })).toBeVisible();
    await klient.close();
  }
});

test("nieznany kod pocztowy: region nie jest zgadywany, montaż „wycena po kontakcie”", async ({ page }) => {
  await page.goto(WYNIK.replace("kod=30-001", "kod=15-001"));
  await oczekujStronyBezBledu(page);
  const main = page.locator("main");
  await expect(main).not.toContainText("małopolskie");
  await expect(main).toContainText("wycena po kontakcie");
});

test("zapytanie z regionu bez przydziału trafia do kolejki ręcznej", async ({ page }) => {
  await page.goto("/zapytanie?kod=15-001&kat=kociol-zgazowujacy-drewno");
  await page.getByLabel("Imię", { exact: true }).fill("Kolejka E2E");
  await page.getByLabel("Telefon", { exact: true }).fill(losowyTelefon());
  await page.getByLabel("Termin inwestycji").selectOption("nie_wiem");
  await page.getByLabel(/kontakt telefoniczny w sprawie mojego zapytania/).check();
  await page.getByLabel(/przekazanie mojego zapytania instalatorom/).check();
  await wyslijZapytanie(page);
  const numer = (await page.locator("p.font-naglowek").first().innerText()).trim();
  const z = await zapytanieZBazy(numer);
  expect(z?.instalatorId ?? null).toBeNull();
  expect(z?.status).toBe("DO_RECZNEGO_PRZYDZIALU");
});
