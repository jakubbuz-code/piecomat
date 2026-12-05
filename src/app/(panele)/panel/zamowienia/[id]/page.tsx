import Link from "next/link";
import { notFound } from "next/navigation";
import { bazaDostepna } from "@/lib/db";
import { dataGodzina } from "@/lib/format";
import { kwotaDokladna } from "@/lib/hurtownie/ceny";
import { ETYKIETY_STATUSU_ZAMOWIENIA, PRZEJSCIA_ZAMOWIENIA, sumaNetto } from "@/lib/hurtownie/zamowienia";
import { zamowienieZPozycjami } from "@/lib/hurtownie/zamowieniaSerwer";
import { Tabela, TytulPanelu } from "@/components/panel/Powloka";
import { Sekcja } from "@/components/panel/nadzor/Wspolne";
import { Demo } from "@/components/ui/Odznaka";
import { FormularzAkcji } from "@/components/panel/ceny/FormularzAkcji";
import { zmienStatus } from "../akcje";

interface Wpis { status: keyof typeof ETYKIETY_STATUSU_ZAMOWIENIA; kto: string; kiedy: string; uwaga?: string }

export default async function Zamowienie({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!bazaDostepna()) notFound();
  const z = await zamowienieZPozycjami(id);
  if (!z) notFound();
  const suma = sumaNetto(z.pozycjeNowe);
  const historia = (Array.isArray(z.historia) ? z.historia : []) as unknown as Wpis[];
  return (
    <>
      <Link href="/panel/zamowienia" className="link text-sm">← Zamówienia do hurtowni</Link>
      <div className="mt-3"><TytulPanelu tytul={`Zamówienie ${z.numer}`} opis={`${z.hurtownia.nazwa} · zapytanie ${z.zapytanie?.numer ?? "–"} · status: ${ETYKIETY_STATUSU_ZAMOWIENIA[z.status]}`} akcje={
        <div className="flex items-center gap-2">{z.demo && <Demo />}<a className="przycisk-drugi" href={`/api/panel/zamowienia/${z.id}/csv`}>Eksport CSV dla hurtowni</a></div>
      } /></div>
      {z.notatka && <p className="text-sm text-amber-800">{z.notatka}</p>}

      <Sekcja tytul="Pozycje">
        <Tabela naglowki={["Lp.", "Nazwa", "EAN", "Kod producenta", "Ilość", "Cena zakupu netto", "Uwaga"]}>
          {z.pozycjeNowe.map((p, i) => (
            <tr key={i}>
              <td className="px-4 py-2">{i + 1}</td><td className="px-4 py-2">{p.nazwa}</td><td className="px-4 py-2">{p.ean ?? "–"}</td><td className="px-4 py-2">{p.kodProducenta ?? "–"}</td>
              <td className="px-4 py-2">{p.ilosc.toLocaleString("pl-PL")} {p.jednostka}</td><td className="px-4 py-2">{kwotaDokladna(p.cenaZakupuNetto)}</td><td className="px-4 py-2 text-xs">{p.uwaga ?? ""}</td>
            </tr>
          ))}
        </Tabela>
        <p className="mt-2 text-sm">Suma zakupu netto: <strong>{kwotaDokladna(suma)}</strong>{suma == null && " (część pozycji bez ceny)"}</p>
      </Sekcja>

      <Sekcja tytul="Zmiana statusu" opis="„Wysłane” wysyła zamówienie e-mailem na adres hurtowni (skrzynka nadawcza – dostawca e-mail to atrapa). Przy zamówieniu klienta jego status zmienia się na „zamówione”.">
        {PRZEJSCIA_ZAMOWIENIA[z.status].length === 0 ? <p className="text-sm text-pomocniczy">Status końcowy.</p> : (
          <div className="karta space-y-3 p-5">
            {PRZEJSCIA_ZAMOWIENIA[z.status].map((na) => (
              <FormularzAkcji key={na} akcja={zmienStatus.bind(null, z.id, na)} przycisk={`→ ${ETYKIETY_STATUSU_ZAMOWIENIA[na]}`} drugi={na === "ANULOWANE"} className="flex flex-wrap items-center gap-3">
                <input name="uwaga" className="pole min-h-10 w-72" placeholder="uwaga (opcjonalnie)" maxLength={300} aria-label={`Uwaga do zmiany na ${ETYKIETY_STATUSU_ZAMOWIENIA[na]}`} />
              </FormularzAkcji>
            ))}
          </div>
        )}
      </Sekcja>

      <Sekcja tytul="Historia">
        <ul className="space-y-1 text-sm">{historia.map((h, i) => <li key={i}>{dataGodzina(h.kiedy)} · <strong>{ETYKIETY_STATUSU_ZAMOWIENIA[h.status] ?? h.status}</strong> · {h.kto}{h.uwaga ? ` – ${h.uwaga}` : ""}</li>)}</ul>
      </Sekcja>
    </>
  );
}
