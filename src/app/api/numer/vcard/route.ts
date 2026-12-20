import { marka } from "@/config/marka";
import { numerPiecomatu } from "@/lib/centralka/operator";
import { vcardPiecomatu } from "@/lib/numer/vcard";

export const dynamic = "force-dynamic";

/** Wizytówka vCard z numerem Piecomatu. Brak NUMER_PIECOMATU → 404 (numer w przygotowaniu). */
export function GET() {
  const numer = numerPiecomatu();
  if (!numer) return new Response("Numer Piecomatu jest w przygotowaniu.", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  const tresc = vcardPiecomatu({
    numer,
    nazwa: marka.nazwa,
    adres: `https://${marka.domena}/numer`,
    notatka: "Z tego numeru dzwonimy w sprawie Twojego zapytania o ogrzewanie i łączymy Cię z jednym instalatorem.",
  });
  return new Response(tresc, {
    headers: { "Content-Type": "text/vcard; charset=utf-8", "Content-Disposition": 'attachment; filename="piecomat.vcf"', "Cache-Control": "no-store" },
  });
}
