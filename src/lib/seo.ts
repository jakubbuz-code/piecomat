import { marka } from "@/config/marka";

/** Adres serwisu bez końcowego ukośnika. */
export const adresSerwisu = `https://${marka.domena}`;

/**
 * Czy serwis ma być niewidoczny dla wyszukiwarek (staging, wersja demo).
 * Sterowane zmiennymi NOINDEX=true albo DEMO_MODE=true.
 */
export function czyNoindex(env: Record<string, string | undefined> = process.env): boolean {
  return env.NOINDEX === "true" || env.DEMO_MODE === "true";
}

/** Ścieżki paneli, logowania, strefy klienta i wyników z parametrami – poza indeksem i sitemap. */
export const sciezkiPrywatne = [
  "/panel",
  "/instalator",
  "/logowanie",
  "/konto",
  "/api",
  "/strefa-klienta",
  "/zapytanie",
  "/dobor/wynik",
  "/zdjecia",
  "/idz",
  "/gdzie-kupic",
];

export const logoSerwisu = `${adresSerwisu}/logo/logo-jasne.png`;

/** Organizacja: wyłącznie nazwa, adres strony i logo – bez adresu, telefonu i ocen. */
export function organizacjaJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: marka.nazwa,
    url: adresSerwisu,
    logo: logoSerwisu,
  };
}

export interface ElementOkruszka {
  nazwa: string;
  /** Ścieżka względem domeny; ostatni element zwykle bez adresu. */
  url?: string;
}

export function breadcrumbJsonLd(elementy: ElementOkruszka[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: elementy.map((e, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: e.nazwa,
      ...(e.url ? { item: `${adresSerwisu}${e.url}` } : {}),
    })),
  };
}

/** Strona redakcji – autor treści (poradniki, metodologia doboru i porównań). */
export const sciezkaRedakcji = "/redakcja";

/** Autor poradników: zespół redakcyjny opisany na /redakcja (bez nazwisk, których nie mamy). */
export function autorRedakcjaJsonLd() {
  return {
    "@type": "Organization",
    name: `Redakcja ${marka.nazwa}`,
    url: `${adresSerwisu}${sciezkaRedakcji}`,
  };
}

/** Serwis jako całość. Bez SearchAction – serwis nie ma wyszukiwarki pełnotekstowej pod jednym adresem. */
export function serwisJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: marka.nazwa,
    url: adresSerwisu,
    inLanguage: "pl-PL",
    publisher: { "@type": "Organization", name: marka.nazwa, url: adresSerwisu },
  };
}

/**
 * Poradnik: tytuł, opis, autor (Redakcja → /redakcja), wydawca i data aktualizacji (gdy w formacie RRRR-MM-DD).
 * Bez daty publikacji, której brak w danych.
 */
export function artykulJsonLd(p: { tytul: string; opis: string; sciezka: string; aktualizacja?: string }) {
  const data = p.aktualizacja && /^\d{4}-\d{2}-\d{2}$/.test(p.aktualizacja) ? p.aktualizacja : undefined;
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: p.tytul,
    description: p.opis,
    inLanguage: "pl-PL",
    mainEntityOfPage: `${adresSerwisu}${p.sciezka}`,
    author: autorRedakcjaJsonLd(),
    publisher: organizacjaJsonLd(),
    ...(data ? { dateModified: data } : {}),
  };
}
