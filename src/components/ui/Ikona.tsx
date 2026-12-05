/** Ikony liniowe (bez emoji). */
const sciezki: Record<string, string> = {
  plomien: "M12 3c1 3 4 5 4 9a4 4 0 0 1-8 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 0-8z",
  pompa: "M4 6h16v12H4zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 9v6M9 12h6",
  klima: "M3 7h18v6H3zM6 16l-1 3M12 16v3M18 16l1 3",
  gaz: "M12 3c2 3 5 6 5 10a5 5 0 0 1-10 0c0-4 3-7 5-10zM12 13v4",
  prad: "M13 2 4 14h7l-1 8 9-12h-7z",
  drewno: "M4 17h16M6 13h12M8 9h8M12 9V5",
  kominek: "M5 21V8l7-5 7 5v13M9 21v-6h6v6",
  pytanie: "M9 9a3 3 0 1 1 4 2.8c-.7.3-1 1-1 1.7V15M12 18h.01",
  dom: "M3 11 12 4l9 7M5 10v10h14V10",
  kalkulator: "M6 3h12v18H6zM9 7h6M9 11h.01M12 11h.01M15 11h.01M9 15h.01M12 15h.01M15 15h.01",
  porownaj: "M4 6h7v14H4zM13 4h7v16h-7z",
  dotacja: "M12 2v20M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6",
  check: "M5 12l5 5L20 7",
  strzalka: "M5 12h14M13 6l6 6-6 6",
  wstecz: "M19 12H5M11 6l-6 6 6 6",
  telefon: "M5 4h4l2 5-3 2a11 11 0 0 0 5 5l2-3 5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z",
  dokument: "M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6",
  narzedzia: "M14 6a4 4 0 0 0 5 5l-9 9-3-3 9-9a4 4 0 0 1-2-2zM4 4l4 4",
  uzytkownik: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0",
  wyloguj: "M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10",
  menu: "M4 7h16M4 12h16M4 17h16",
  zdjecie: "M4 6h16v12H4zM8 13l3-3 5 5M15 10h.01",
  ostrzezenie: "M12 3 2 20h20zM12 10v4M12 17h.01",
  tarcza: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4",
  komin: "M7 21V10h10v11M5 10h14M9 10V6h6v4M4 21h16",
  klodka: "M6 11h12v10H6zM9 11V7a3 3 0 0 1 5.8-1M12 15v2",
  info: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v6M12 8h.01",
};

export function Ikona({ nazwa, className = "h-5 w-5" }: { nazwa: keyof typeof sciezki | string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={sciezki[nazwa] ?? sciezki.info} />
    </svg>
  );
}
