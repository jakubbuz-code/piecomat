import Link from "next/link";
import { notFound } from "next/navigation";
import { bazaDostepna, db } from "@/lib/db";
import { dataGodzina } from "@/lib/format";
import { zlote } from "@/lib/portfel/ustawienia";
import { Tabela, TytulPanelu } from "@/components/panel/Powloka";
import { Sekcja } from "@/components/panel/nadzor/Wspolne";
import { Demo } from "@/components/ui/Odznaka";
import { ETYKIETY_ZAMOWIENIA_KLIENTA } from "@/lib/sprzedaz/reguly";
import { kwotaRaportu } from "@/lib/sprzedaz/marza";
import { marzaZamowienia } from "@/lib/sprzedaz/serwer";
import { operatorPlatnosciKlienta } from "@/lib/sprzedaz/operator";
import { akcjaWplataDoWyjasnienia } from "./akcje";

export const dynamic = "force-dynamic";

/** Zamówienia klientów (etap 15) z raportem marży per zamówienie. */
export default async function Sprzedaz() {
  if (!bazaDostepna()) notFound();
  const lista = await db().zamowienieKlienta.findMany({
    orderBy: { utworzono: "desc" }, take: 200,
    include: { zapytanie: { select: { numer: true } }, pozycje: true, wpisy: { select: { kwotaGrosze: true } }, zamowieniaHurtowni: { select: { status: true, pozycje: { select: { ilosc: true, cenaZakupuNetto: true } } } } },
  });
  const doWyjasnienia = await db().wplataDoWyjasnienia.findMany({
    where: { status: "DO_WYJASNIENIA" }, orderBy: { utworzono: "asc" }, take: 100, include: { zamowienie: { select: { id: true, numer: true } } },
  });
  const op = operatorPlatnosciKlienta();
  return (
    <>
      <TytulPanelu tytul="Sprzedaż i płatności" opis="Zamówienia klientów na zatwierdzone zestawy, płatności (atrapa operatora w trybie testowym), statusy, zwroty i raport marży."
        akcje={<Link className="przycisk-drugi" href="/panel/sprzedaz/ustawienia">Zaliczka i regulamin</Link>} />
      <p className="text-sm">{op ? <>Operator płatności: <strong>{op.nazwa}</strong>{op.testowy ? " (tryb testowy – nic nie jest pobierane)" : ""}.</> : "Płatności wyłączone: operator płatności do ustalenia (włącz DEMO_MODE albo PLATNOSCI_TRYB=test, aby testować)."}</p>
      {doWyjasnienia.length > 0 && (
        <Sekcja tytul="Wpłaty do wyjaśnienia / do zwrotu" opis="Operator potwierdził wpłatę dla płatności, która była już anulowana (np. konfiguracja zmieniła się w trakcie płacenia). Wpłata nie jest zaksięgowana na zamówieniu – zwróć pieniądze klientowi albo wyjaśnij i oznacz.">
          <Tabela naglowki={["Zamówienie", "Kwota", "Powód", "Zgłoszono", "Decyzja"]}>
            {doWyjasnienia.map((w) => (
              <tr key={w.id}>
                <td className="px-4 py-3"><Link className="link font-semibold" href={`/panel/sprzedaz/${w.zamowienie.id}`}>{w.zamowienie.numer}</Link> {w.demo && <Demo />}</td>
                <td className="px-4 py-3">{zlote(w.kwotaGrosze)}</td>
                <td className="px-4 py-3 text-sm">{w.powod}</td>
                <td className="px-4 py-3">{dataGodzina(w.utworzono)}</td>
                <td className="px-4 py-3">
                  <form action={akcjaWplataDoWyjasnienia} className="flex gap-2">
                    <input type="hidden" name="id" value={w.id} />
                    <button className="przycisk-drugi" name="na" value="ZWROCONA">Zwrócona</button>
                    <button className="przycisk-drugi" name="na" value="WYJASNIONA">Wyjaśniona</button>
                  </form>
                </td>
              </tr>
            ))}
          </Tabela>
        </Sekcja>
      )}
      <Sekcja tytul="Zamówienia klientów" opis="Marża = sprzedaż netto − zakup netto (Decimal, zaokrąglenie do grosza ROUND_HALF_UP). Koszt z zamówienia w hurtowni, a gdy go nie ma – z cen zakupu w chwili zamówienia. Brak ceny = do weryfikacji.">
        {lista.length === 0 ? <p className="text-sm text-pomocniczy">Brak zamówień.</p> : (
          <Tabela naglowki={["Numer", "Zapytanie", "Status", "Brutto", "Wpłacono", "Sprzedaż netto", "Zakup netto", "Marża", "Utworzono"]}>
            {lista.map((z) => {
              const m = marzaZamowienia(z);
              return (
                <tr key={z.id}>
                  <td className="px-4 py-3"><Link className="link font-semibold" href={`/panel/sprzedaz/${z.id}`}>{z.numer}</Link> {z.demo && <Demo />}</td>
                  <td className="px-4 py-3">{z.zapytanie.numer}</td>
                  <td className="px-4 py-3">{ETYKIETY_ZAMOWIENIA_KLIENTA[z.status]}</td>
                  <td className="px-4 py-3">{zlote(z.kwotaBruttoGrosze)}</td>
                  <td className="px-4 py-3">{zlote(z.wpisy.reduce((s, w) => s + w.kwotaGrosze, 0))}</td>
                  <td className="px-4 py-3">{kwotaRaportu(m.sprzedazNetto)}</td>
                  <td className="px-4 py-3">{kwotaRaportu(m.zakupNetto)}</td>
                  <td className="px-4 py-3">{kwotaRaportu(m.marzaNetto)}{m.marzaProc != null && <span className="text-pomocniczy"> ({m.marzaProc.replace(".", ",")}%)</span>}</td>
                  <td className="px-4 py-3">{dataGodzina(z.utworzono)}</td>
                </tr>
              );
            })}
          </Tabela>
        )}
      </Sekcja>
    </>
  );
}
