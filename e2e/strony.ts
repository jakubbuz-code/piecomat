/** Strony publiczne sprawdzane na telefonie i pod kątem dostępności. */
export const WYNIK = "/dobor/wynik?kod=30-001&metraz=140&rok=1996-2008&ocieplenie=czesciowe&paliwo=nie_wiem&ogrzewanie=grzejniki&osoby=4";

export const STRONY_PUBLICZNE = [
  "/",
  "/nie-wiem",
  "/dobor",
  WYNIK,
  "/produkty/demotherm-pellet-16",
  "/porownaj",
  "/porownaj/kociol-pellet?kod=30-001",
  "/porownaj/zrodla-ciepla?kod=30-001&metraz=140&rok=1996-2008",
  "/kalkulator?kod=30-001&produkt=demotherm-pellet-16",
  "/dotacje",
  "/zapytanie?kod=30-001&kat=kociol-pellet",
  "/zapytanie/dziekujemy?numer=PCM-DEMO-1234",
  "/poradnik",
  "/poradniki",
  "/poradniki/jak-dobrac-moc-zrodla-ciepla",
  "/zdjecia",
  "/strefa-klienta/demo",
  "/dla-instalatorow",
  "/dla-instalatorow/rejestracja",
  "/polityka-prywatnosci",
  "/regulamin",
  "/logowanie",
];

export const STRONY_NADZORU = ["/panel", "/panel/zapytania", "/panel/produkty", "/panel/schematy", "/panel/cenniki", "/panel/instalatorzy", "/panel/dotacje", "/panel/raporty", "/panel/zamowienia", "/panel/ceny"];
export const STRONY_INSTALATORA = ["/instalator", "/instalator/cennik", "/instalator/portfel", "/instalator/serwis", "/instalator/obszar", "/instalator/firma"];
