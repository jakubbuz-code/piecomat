/**
 * Bezpieczny podzbiór MDX dla poradników (bez zależności i bez wykonywania kodu).
 * Obsługiwane: frontmatter (`klucz: wartość`), nagłówki `##`/`###`, akapity, listy `- `,
 * **pogrubienie**, linki `[tekst](/sciezka)` lub https oraz komponenty z białej listy
 * w osobnej linii: `<WejscieDoDoboru tekst="…" href="/dobor" />`, `<Uwaga>tekst</Uwaga>`.
 * Inne znaczniki są błędem – treść nie może wstrzyknąć HTML ani skryptu.
 */
export type Inline =
  | { typ: "tekst"; t: string }
  | { typ: "pogrubienie"; t: string }
  | { typ: "link"; t: string; href: string };

export type Blok =
  | { typ: "naglowek"; poziom: 2 | 3; tekst: string }
  | { typ: "akapit"; tresc: Inline[] }
  | { typ: "lista"; elementy: Inline[][] }
  | { typ: "wejscie"; tekst: string; href: string }
  | { typ: "uwaga"; tekst: string };

export interface DokumentMdx { meta: Record<string, string>; bloki: Blok[] }

export const KOMPONENTY_MDX = ["WejscieDoDoboru", "Uwaga"] as const;

/** Linki: wewnętrzne ścieżki (bez „//”) albo https. */
/** Ścieżka wewnętrzna: zaczyna się od „/”, bez „//” i „/\” na początku (adres protokołowo-względny), bez spacji i „\”. */
export const WEWNETRZNY_HREF = /^\/(?![\/\\])[^\s\\]*$/;
export const hrefWewnetrzny = (h: string) => WEWNETRZNY_HREF.test(h);

export function bezpiecznyHref(h: string): boolean {
  return hrefWewnetrzny(h) || /^https:\/\/[^\s\\]+$/.test(h);
}

/** Kotwica nagłówka (id w HTML): małe litery bez polskich znaków, słowa łączone „-”. */
export function kotwica(tekst: string): string {
  const mapa: Record<string, string> = { ą: "a", ć: "c", ę: "e", ł: "l", ń: "n", ó: "o", ś: "s", ź: "z", ż: "z" };
  return tekst
    .toLowerCase()
    .replace(/[ąćęłńóśźż]/g, (c) => mapa[c] ?? c)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

/** Twarde spacje w liczbach i przed jednostką („12 600 zł” nie łamie się między wierszami). */
export const twardeSpacje = (t: string) => t.replace(/(\d) (?=\d{3}(?!\d))/g, "$1\u00a0").replace(/(\d) (?=(zł|kW|kWh|dni|lat|r\.)(?![\p{L}]))/gu, "$1\u00a0");

export function parsujInline(zrodlo: string): Inline[] {
  const s = twardeSpacje(zrodlo);
  const wynik: Inline[] = [];
  const re = /\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let ost = 0;
  for (const m of s.matchAll(re)) {
    if (m.index! > ost) wynik.push({ typ: "tekst", t: s.slice(ost, m.index) });
    if (m[1] != null) wynik.push({ typ: "pogrubienie", t: m[1] });
    else {
      if (!bezpiecznyHref(m[3])) throw new Error(`Niedozwolony link: ${m[3]}`);
      wynik.push({ typ: "link", t: m[2], href: m[3] });
    }
    ost = m.index! + m[0].length;
  }
  if (ost < s.length) wynik.push({ typ: "tekst", t: s.slice(ost) });
  return wynik;
}

function atrybuty(s: string): Record<string, string> {
  const a: Record<string, string> = {};
  const reszta = s.replace(/(\w+)="([^"]*)"/g, (_, k: string, v: string) => { a[k] = v; return ""; }).trim();
  if (reszta) throw new Error(`Niepoprawne atrybuty komponentu: ${reszta}`);
  return a;
}

export function parsujMdx(zrodlo: string): DokumentMdx {
  const tekst = zrodlo.replace(/\r\n?/g, "\n");
  const meta: Record<string, string> = {};
  let tresc = tekst;
  const fm = /^---\n([\s\S]*?)\n---\n?/.exec(tekst);
  if (fm) {
    for (const l of fm[1].split("\n")) {
      if (!l.trim() || l.trim().startsWith("#")) continue;
      const i = l.indexOf(":");
      if (i < 1) throw new Error(`Niepoprawna linia nagłówka: ${l}`);
      meta[l.slice(0, i).trim()] = l.slice(i + 1).trim().replace(/^"(.*)"$/, "$1");
    }
    tresc = tekst.slice(fm[0].length);
  }

  const bloki: Blok[] = [];
  let akapit: string[] = [];
  let lista: string[] = [];
  const zamknij = () => {
    if (akapit.length) bloki.push({ typ: "akapit", tresc: parsujInline(akapit.join(" ")) });
    if (lista.length) bloki.push({ typ: "lista", elementy: lista.map(parsujInline) });
    akapit = []; lista = [];
  };
  for (const surowa of tresc.split("\n")) {
    const l = surowa.trim();
    if (!l) { zamknij(); continue; }
    if (l.startsWith("{/*") && l.endsWith("*/}")) continue; // komentarz MDX
    const n = /^(#{2,3})\s+(.+)$/.exec(l);
    if (n) { zamknij(); bloki.push({ typ: "naglowek", poziom: n[1].length as 2 | 3, tekst: n[2] }); continue; }
    if (l.startsWith("#")) throw new Error("Nagłówek pierwszego poziomu pochodzi z tytułu – użyj ##.");
    const w = /^<WejscieDoDoboru\s+(.*?)\s*\/>$/.exec(l);
    if (w) {
      zamknij();
      const a = atrybuty(w[1]);
      if (!a.tekst || !a.href || !hrefWewnetrzny(a.href)) throw new Error("WejscieDoDoboru wymaga atrybutów tekst i href (ścieżka wewnętrzna).");
      bloki.push({ typ: "wejscie", tekst: a.tekst, href: a.href });
      continue;
    }
    const u = /^<Uwaga>(.+)<\/Uwaga>$/.exec(l);
    if (u) { zamknij(); bloki.push({ typ: "uwaga", tekst: u[1] }); continue; }
    if (l.startsWith("<")) throw new Error(`Niedozwolony znacznik: ${l.slice(0, 40)}`);
    const li = /^-\s+(.+)$/.exec(l);
    if (li) { if (akapit.length) zamknij(); lista.push(li[1]); continue; }
    if (lista.length) zamknij();
    akapit.push(l);
  }
  zamknij();
  return { meta, bloki };
}
