/**
 * Ikony liniowe Piecomatu – jeden zestaw: siatka 24 px, obrys 1,75 px, zaokrąglone zakończenia, bez wypełnień.
 * Rysowane w duchu rysunku technicznego. Bez emoji i bez obcych symboli (np. „$” – dotacja to dokument z pieczęcią).
 */
const sciezki = {
  // Technologie (piktogramy)
  pompa: "M3 6.5h18v11H3zM11 12a3.5 3.5 0 1 0-7 0 3.5 3.5 0 0 0 7 0zM7.5 8.5v7M4 12h7M14 9.5h4.5M14 12h4.5M14 14.5h4.5M5 17.5V20M19 17.5V20",
  pellet: "M7 8.5a2 1.5 0 1 0 4 0 2 1.5 0 0 0-4 0zM13 13a2 1.5 0 1 0 4 0 2 1.5 0 0 0-4 0zM6 15.5a2 1.5 0 1 0 4 0 2 1.5 0 0 0-4 0zM14 6a2 1.5 0 1 0 4 0 2 1.5 0 0 0-4 0z",
  drewno: "M4 9.5h13.5M4 16.5h13.5M17.5 9.5a2 3.5 0 1 1 0 7 2 3.5 0 0 1 0-7zM4 9.5a2 3.5 0 0 0 0 7M17.5 11.6a.6 1.4 0 1 0 0 .01M8 12.5h5",
  gaz: "M12 3.5c2.5 3.2 5.5 6.2 5.5 10a5.5 5.5 0 0 1-11 0c0-3.8 3-6.8 5.5-10zM12 13c1 1.2 2 2.1 2 3.4a2 2 0 0 1-4 0c0-1.3 1-2.2 2-3.4z",
  klima: "M3 5.5h18v7H3zM6 10h12M8 15.5c0 1.5-1 2-1 3.5M12 15.5v4M16 15.5c0 1.5 1 2 1 3.5",
  prad: "M13 2.5 5 13.5h6.5l-1.5 8 8-11h-6.5z",
  plomien: "M12 3c1 3 4.5 5 4.5 9.5a4.5 4.5 0 0 1-9 0c0-2.2 1-3.5 2.2-4.6.2 2 1 3.1 2.3 3.1 0-3-1-5 0-8z",
  kominek: "M4 21V9h16v12M2.5 9h19M8 21v-5.5a4 4 0 0 1 8 0V21M12 13.5c.8.9 1.5 1.6 1.5 2.6a1.5 1.5 0 0 1-3 0c0-1 .7-1.7 1.5-2.6z",
  komin: "M7 21V10h10v11M5 10h14M9 10V5h6v5M4 21h16",

  // Nawigacja i akcje
  strzalka: "M5 12h14M13 6l6 6-6 6",
  wstecz: "M19 12H5M11 6l-6 6 6 6",
  zewnetrzny: "M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5",
  menu: "M4 7h16M4 12h16M4 17h16",
  zamknij: "M6 6l12 12M18 6 6 18",
  check: "M5 12.5l4.5 4.5L19 7.5",
  plus: "M12 5v14M5 12h14",
  szukaj: "M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5 20 20",
  wyloguj: "M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10",

  // Treść i dane
  dom: "M3.5 11 12 4l8.5 7M5.5 9.5V20h13V9.5M10 20v-5.5h4V20",
  budynek: "M4 21V5h10v16M14 10h6v11M2.5 21h19M7 8h1M10.5 8h1M7 11.5h1M10.5 11.5h1M7 15h1M10.5 15h1M17 13.5h.01M17 17h.01",
  kalkulator: "M6 3h12v18H6zM9 7h6M9 11h.01M12 11h.01M15 11h.01M9 14.5h.01M12 14.5h.01M15 14.5h.01M9 18h.01M12 18h.01M15 18h.01",
  porownaj: "M4 5h6.5v15H4zM13.5 5H20v15h-6.5zM6.5 9h1.5M6.5 12h1.5M16 9h1.5M16 12h1.5",
  // Dotacja: dokument z okrągłą pieczęcią (nie symbol waluty).
  dotacja: "M6 3h8l4 4v6M14 3v4h4M6 3v18h6M9 9h5M9 12.5h4M17.5 14a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM16 19.6V22l1.5-.8 1.5.8v-2.4",
  dokument: "M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6",
  ksiazka: "M4 5.5C6.5 4.5 9.5 4.5 12 6c2.5-1.5 5.5-1.5 8-.5V19c-2.5-1-5.5-1-8 .5-2.5-1.5-5.5-1.5-8-.5zM12 6v13.5",
  czat: "M4 5h16v11H9l-5 4zM8 9.5h8M8 12.5h5",
  pytanie: "M9.2 9.2a2.9 2.9 0 1 1 3.9 2.7c-.7.3-1.1.9-1.1 1.6v.8M12 17.5h.01M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z",
  info: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v6M12 7.5h.01",
  ostrzezenie: "M12 3.5 2.5 20h19zM12 10v4.5M12 17.2h.01",
  zrodlo: "M9 15l6-6M10.5 6.5l1.8-1.8a3.5 3.5 0 0 1 5 5l-1.8 1.8M13.5 17.5l-1.8 1.8a3.5 3.5 0 0 1-5-5l1.8-1.8",
  narzedzia: "M14.5 5.5a4 4 0 0 0 4.9 4.9L10 19.8 7.2 17l9.4-9.4M4 4l4 4M3.5 7.5l4-4",
  telefon: "M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z",
  uzytkownik: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 21a7.5 7.5 0 0 1 15 0",
  zdjecie: "M4 6h16v12H4zM7.5 15l3.5-3.5 3 3 2-2 2.5 2.5M15.5 9.5h.01",
  tarcza: "M12 3l7.5 3v6c0 4.7-3.3 7.8-7.5 9-4.2-1.2-7.5-4.3-7.5-9V6zM9 12l2 2 4-4",
  klodka: "M6 11h12v10H6zM9 11V7.5a3 3 0 0 1 6 0V11M12 15v2",
  licencja: "M5 4h14v12H5zM8.5 8h7M8.5 11h4.5M10 16l-1.5 4.5L12 19l3.5 1.5L14 16",
  pinezka: "M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11zM12 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z",
} as const;

export type NazwaIkony = keyof typeof sciezki;

/** Nazwy spoza zestawu (np. z danych) dostają ikonę „info” – bez błędu. */
export function Ikona({ nazwa, className = "h-5 w-5", tytul }: { nazwa: NazwaIkony | (string & {}); className?: string; tytul?: string }) {
  const d = (sciezki as Record<string, string>)[nazwa] ?? sciezki.info;
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden={tytul ? undefined : true} role={tytul ? "img" : undefined}>
      {tytul && <title>{tytul}</title>}
      <path d={d} />
    </svg>
  );
}

export const nazwyIkon = Object.keys(sciezki) as NazwaIkony[];
