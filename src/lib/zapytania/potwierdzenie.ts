import "server-only";
import { konfiguracja } from "@/lib/konfiguracja";
import { adresStrony, wyslijEmail } from "@/lib/email/serwer";
import { potwierdzenieZapytania } from "@/lib/email/szablony";
import { tokenZdjec } from "@/lib/pliki/token";
import { tokenStrefy } from "@/lib/strefa/token";

/** Po przyjęciu zapytania: token do dosyłania zdjęć i e-mail z potwierdzeniem (gdy klient podał adres). */
export async function potwierdzKlientowi(z: { id: string; numer: string; imie: string; email: string | null }): Promise<string> {
  const t = await tokenZdjec(z.id);
  if (z.email) {
    const tresc = potwierdzenieZapytania({ numer: z.numer, imie: z.imie, linkZdjec: `${adresStrony()}/zdjecia?t=${t}`, linkStrefy: `${adresStrony()}/strefa-klienta/${await tokenStrefy(z.id)}`, godziny: konfiguracja.godzinyCallCenter.wartosc });
    // Błąd zapisu e-maila nie może zablokować zapytania klienta.
    await wyslijEmail({ ...tresc, do: z.email, zapytanieId: z.id }).catch((e) => console.error("E-mail potwierdzenia:", e instanceof Error ? e.message : e));
  }
  return t;
}
