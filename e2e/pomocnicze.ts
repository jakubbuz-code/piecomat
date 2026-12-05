import { expect, type BrowserContext, type Page } from "playwright/test";
import pg from "pg";
import { tokenStrefy } from "../src/lib/strefa/token";

/** Wspólne pomocniki testów e2e. */

export const KONTA = {
  admin: "admin@demo.piecomat.pl",
  nadzor: "nadzor@demo.piecomat.pl",
  instalator: "instalator@demo.piecomat.pl",
} as const;

/** Ustawia wybór z banera cookies (bez zgód opcjonalnych albo ze statystycznymi), żeby baner nie zasłaniał treści. */
export async function ustawZgodyCookies(ctx: BrowserContext, baseURL: string, z: { statystyczne?: boolean; marketingowe?: boolean } = {}) {
  await ctx.addCookies([{ name: "pcm_cookies", value: `v1.s${z.statystyczne ? 1 : 0}.m${z.marketingowe ? 1 : 0}`, url: baseURL }]);
}

/** Logowanie kontem demo (hasło „demo”). Konta demo nie mają 2FA; konta z bazy dla nadzoru wymagałyby kodu TOTP. */
export async function zaloguj(page: Page, email: string) {
  await page.goto("/logowanie");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Hasło").fill("demo");
  await page.getByRole("button", { name: "Zaloguj się" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/logowanie"));
  await page.waitForLoadState("networkidle");
  if (new URL(page.url()).pathname.startsWith("/konto/2fa")) throw new Error("Konto wymaga konfiguracji 2FA – w trybie demo nie powinno.");
}

/** Zbiera nieobsłużone wyjątki JS ze strony (błędy aplikacji po stronie przeglądarki). */
export function zbierajBledy(page: Page): string[] {
  const bledy: string[] = [];
  page.on("pageerror", (e) => bledy.push(e.message));
  return bledy;
}

/** Strona nie pokazuje ekranu błędu Next.js ani naszego komunikatu o błędzie. */
export async function oczekujStronyBezBledu(page: Page) {
  await expect(page.locator("h1").first()).toBeVisible();
  const tekst = await page.locator("body").innerText();
  expect(tekst).not.toMatch(/Application error|Unhandled Runtime Error|Internal Server Error|This page could not be found/i);
  await expect(page.locator("nextjs-portal [data-nextjs-dialog]")).toHaveCount(0);
}

/**
 * Elementy wychodzące poza szerokość okna (poziome przewijanie albo ucięta treść – html/body mają overflow-x: clip).
 * Pomija elementy wewnątrz kontenerów z własnym przewijaniem (np. tabele w overflow-x-auto) i elementy ukryte dla czytników.
 */
export async function elementyPozaEkranem(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const szer = document.documentElement.clientWidth;
    const wynik: string[] = [];
    if (document.documentElement.scrollWidth > szer + 1) wynik.push(`document.scrollWidth=${document.documentElement.scrollWidth}`);
    for (const el of Array.from(document.querySelectorAll("body *"))) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height || r.right <= szer + 1) continue;
      const s = getComputedStyle(el);
      if (s.position === "fixed" && r.left >= szer) continue;
      let wPrzewijanym = false;
      for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
        const sa = getComputedStyle(a);
        if (/(auto|scroll|hidden|clip)/.test(sa.overflowX)) { wPrzewijanym = a.getBoundingClientRect().right <= szer + 1; if (wPrzewijanym) break; }
      }
      if (wPrzewijanym) continue;
      if (el.closest("[aria-hidden=true]") && r.left < -1000) continue;
      wynik.push(`${el.tagName.toLowerCase()}.${String((el as HTMLElement).className ?? "").slice(0, 50)} (prawa krawędź ${Math.round(r.right)} px)`);
    }
    return wynik.slice(0, 10);
  });
}

/**
 * Podstawowy audyt dostępności (WCAG) bez zewnętrznych bibliotek:
 * etykiety pól, alt obrazów, nazwy przycisków i linków, kolejność nagłówków, język strony, unikalne id.
 */
export async function audytDostepnosci(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const problemy: string[] = [];
    const widoczny = (el: Element) => {
      const s = getComputedStyle(el);
      if (s.display === "none" || s.visibility === "hidden") return false;
      return !el.closest("[aria-hidden=true], [hidden], details:not([open]) > :not(summary)");
    };
    const opis = (el: Element) => `${el.tagName.toLowerCase()}${el.id ? "#" + el.id : ""}${(el as HTMLInputElement).name ? `[name=${(el as HTMLInputElement).name}]` : ""}`;
    const nazwa = (el: Element) => {
      const aria = el.getAttribute("aria-label")?.trim();
      if (aria) return aria;
      const ids = el.getAttribute("aria-labelledby");
      if (ids) return ids.split(/\s+/).map((i) => document.getElementById(i)?.textContent ?? "").join(" ").trim();
      const pole = el as HTMLInputElement;
      if (pole.labels && pole.labels.length) return Array.from(pole.labels).map((l) => l.textContent ?? "").join(" ").trim();
      const tytul = el.getAttribute("title")?.trim();
      if (tytul) return tytul;
      if (["INPUT", "SELECT", "TEXTAREA"].includes(el.tagName)) return "";
      const imgAlt = Array.from(el.querySelectorAll("img[alt], svg[aria-label]")).map((i) => i.getAttribute("alt") ?? i.getAttribute("aria-label")).join(" ");
      return ((el.textContent ?? "") + " " + imgAlt).trim();
    };

    if (!document.documentElement.lang) problemy.push("brak atrybutu lang na <html>");
    if (!document.title.trim()) problemy.push("brak tytułu strony");

    for (const el of Array.from(document.querySelectorAll("input, select, textarea"))) {
      const t = (el as HTMLInputElement).type;
      if (["hidden", "submit", "button", "reset", "image"].includes(t) || !widoczny(el)) continue;
      if (!nazwa(el)) problemy.push(`pole bez etykiety: ${opis(el)}`);
    }
    for (const el of Array.from(document.querySelectorAll("button, a[href], summary, [role=button]"))) {
      if (!widoczny(el)) continue;
      if (!nazwa(el)) problemy.push(`element interaktywny bez nazwy: ${opis(el)} ${(el as HTMLElement).outerHTML.slice(0, 80)}`);
    }
    for (const img of Array.from(document.querySelectorAll("img"))) {
      if (!img.hasAttribute("alt") && widoczny(img)) problemy.push(`obraz bez alt: ${img.getAttribute("src")?.slice(0, 60)}`);
    }
    for (const svg of Array.from(document.querySelectorAll("svg"))) {
      if (!widoczny(svg) || svg.closest("button, a")) continue;
      if (svg.getAttribute("role") === "img" && !svg.getAttribute("aria-label") && !svg.querySelector("title")) problemy.push("grafika svg role=img bez opisu");
    }
    const naglowki = Array.from(document.querySelectorAll("h1, h2, h3, h4, h5, h6")).filter((h) => !h.closest("[aria-hidden=true]"));
    const h1 = naglowki.filter((h) => h.tagName === "H1").length;
    if (h1 !== 1) problemy.push(`liczba nagłówków h1: ${h1}`);
    let poprzedni = 0;
    for (const h of naglowki) {
      const poziom = Number(h.tagName[1]);
      if (poprzedni && poziom > poprzedni + 1) problemy.push(`przeskok nagłówków h${poprzedni} → h${poziom}: „${(h.textContent ?? "").trim().slice(0, 50)}”`);
      poprzedni = poziom;
    }
    const idki = new Map<string, number>();
    for (const el of Array.from(document.querySelectorAll("[id]"))) idki.set(el.id, (idki.get(el.id) ?? 0) + 1);
    for (const [id, ile] of idki) if (ile > 1 && !id.startsWith("__")) problemy.push(`zduplikowane id: ${id} (${ile}×)`);
    return problemy;
  });
}

/** Element z fokusem ma widoczny wskaźnik (outline albo box-shadow). */
export async function fokusWidoczny(page: Page): Promise<{ element: string; widoczny: boolean }> {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body) return { element: "body", widoczny: false };
    const s = getComputedStyle(el);
    const outline = s.outlineStyle !== "none" && parseFloat(s.outlineWidth) >= 1;
    const cien = s.boxShadow !== "none" && s.boxShadow !== "";
    return { element: `${el.tagName.toLowerCase()}:${(el.textContent ?? el.getAttribute("aria-label") ?? "").trim().slice(0, 30)}`, widoczny: outline || cien };
  });
}

let pula: pg.Pool | null = null;
function baza() {
  if (!process.env.DATABASE_URL) throw new Error("Brak DATABASE_URL w .env – testy e2e potrzebują bazy.");
  pula ??= new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
  return pula;
}

export async function zapytanieZBazy(numer: string): Promise<{ id: string; status: string; instalatorId: string | null; wersjaTokenuStrefy: number } | null> {
  const r = await baza().query(`SELECT id, status, "instalatorId", "wersjaTokenuStrefy" FROM "Zapytanie" WHERE numer = $1`, [numer]);
  return r.rows[0] ?? null;
}

/**
 * Link do strefy klienta – w produkcji klient dostaje go e-mailem (w atrapie e-mail token jest zamaskowany),
 * więc test podpisuje token tym samym kodem co serwer (SESSION_SECRET z .env).
 */
export async function linkStrefyKlienta(numer: string): Promise<string> {
  const z = await zapytanieZBazy(numer);
  if (!z) throw new Error(`Nie znaleziono zapytania ${numer} w bazie.`);
  return `/strefa-klienta/${await tokenStrefy(z.id, z.wersjaTokenuStrefy)}`;
}

export async function zamknijBaze() {
  await pula?.end();
  pula = null;
}

/** Unikalny, poprawny numer komórkowy (antyspam odrzuca numery „nietypowe”, duplikaty wykrywa po numerze). */
export function losowyTelefon(): string {
  const cyfry = String(Date.now()).slice(-7) + String(Math.floor(Math.random() * 90 + 10));
  return `6${cyfry.slice(0, 8)}`;
}

/** Poprawny NIP (z sumą kontrolną) – do rejestracji instalatora. */
export function losowyNip(): string {
  const wagi = [6, 5, 7, 2, 3, 4, 5, 6, 7];
  for (;;) {
    const c = Array.from({ length: 9 }, (_, i) => (i === 0 ? 1 + Math.floor(Math.random() * 9) : Math.floor(Math.random() * 10)));
    const k = c.reduce((s, x, i) => s + x * wagi[i], 0) % 11;
    if (k !== 10) return c.join("") + k;
  }
}

/** Wysłanie formularza zapytania; przy podwyższonym ryzyku (np. wiele zgłoszeń z localhost) – potwierdzenie kodem SMS z podglądu demo. */
export async function wyslijZapytanie(page: Page) {
  // Antyspam: formularz wysłany szybciej niż w kilka sekund podnosi ryzyko – czekamy jak człowiek.
  await page.waitForTimeout(4500);
  await page.getByRole("button", { name: "Wyślij zapytanie" }).click();
  await page.waitForURL(/\/zapytanie\/(dziekujemy|potwierdz)/);
  if (page.url().includes("/zapytanie/potwierdz")) {
    const podglad = await page.getByText("Podgląd SMS").innerText();
    const kod = /\b(\d{6})\b/.exec(podglad)?.[1];
    expect(kod, "kod SMS w podglądzie demo").toBeTruthy();
    await page.getByLabel("Kod z SMS-a").fill(kod!);
    await page.getByRole("button", { name: "Potwierdź zapytanie" }).click();
    await page.waitForURL(/\/zapytanie\/dziekujemy/);
  }
}
