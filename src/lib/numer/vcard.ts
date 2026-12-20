/** vCard 3.0 z numerem Piecomatu (przycisk „Zapisz numer w kontaktach” na /numer). */
const ucieczka = (t: string) => t.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/([,;])/g, "\\$1");

export function vcardPiecomatu(o: { numer: string; nazwa: string; adres: string; notatka: string }): string {
  return [
    "BEGIN:VCARD",
    "VERSION:3.0",
    `N:${ucieczka(o.nazwa)};;;;`,
    `FN:${ucieczka(o.nazwa)}`,
    `ORG:${ucieczka(o.nazwa)}`,
    `TEL;TYPE=WORK,VOICE:${o.numer}`,
    `URL:${o.adres}`,
    `NOTE:${ucieczka(o.notatka)}`,
    "END:VCARD",
    "",
  ].join("\r\n");
}
