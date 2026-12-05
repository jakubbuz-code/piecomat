import { db } from "@/lib/db";
import { Odznaka, Demo } from "@/components/ui/Odznaka";
import { dataGodzina } from "@/lib/format";
import { wczytajCentralke } from "@/lib/centralka/baza";
import { formatNumeru, operatorVoip } from "@/lib/centralka/operator";
import { nagrywajPolaczenie } from "@/lib/centralka/ustawienia";
import { czasRozmowy, ETYKIETY_POLACZENIA, KONCOWE } from "@/lib/centralka/zdarzenia";
import { NumerPosredniczacy, SymulacjaPolaczenia, Zadzwon } from "./FormularzeCentralki";

/** Sekcja „Kontakt przez centralkę” w zapytaniu instalatora (15j). Widoczna po przyjęciu zapytania, gdy moduł włączony. */
export async function KontaktCentralka({ zapytanieId, instalatorId, numer, zamkniete }: { zapytanieId: string; instalatorId: string; numer: string; zamkniete: boolean }) {
  const u = await wczytajCentralke(db());
  if (!u.wlaczony) return null;
  const [polaczenia, np] = await Promise.all([
    // Tylko połączenia tej firmy (po przekazaniu zapytania inna firma nie widzi cudzych połączeń).
    db().polaczenieTelefoniczne.findMany({ where: { zapytanieId, instalatorId }, orderBy: { rozpoczeto: "desc" }, take: 20 }),
    db().numerPosredniczacy.findUnique({ where: { zapytanieId } }),
  ]);
  const atrapa = operatorVoip().atrapa;
  return (
    <section className="karta p-5">
      <h2 className="mb-2 flex items-center gap-2 text-lg">Kontakt przez centralkę {atrapa && <Demo />}</h2>
      <p className="mb-3 text-xs text-pomocniczy">Centralka dzwoni najpierw na numer Twojej firmy, potem łączy z klientem. Każde połączenie zapisuje się przy zapytaniu (kto, kiedy, czas, czy odebrane).{atrapa ? " Operator VoIP nie jest jeszcze wybrany – działa atrapa, nikt nie zadzwoni." : ""}</p>
      {nagrywajPolaczenie(u) && <p className="mb-3 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900"><strong>Rozmowy są nagrywane.</strong> Obie strony usłyszą komunikat: „{u.komunikatNagrywania}”</p>}
      {!zamkniete && (
        <div className="space-y-3">
          <Zadzwon numer={numer} />
          {np && !np.zwolniono ? (
            <p className="text-sm">Numer pośredniczący: <strong>{formatNumeru(np.numer)}</strong> {np.demo && <Demo />}<span className="block text-xs text-pomocniczy">Połączenia na ten numer są przekierowywane do Twojej firmy i zapisywane przy zapytaniu.</span></p>
          ) : <NumerPosredniczacy numer={numer} />}
        </div>
      )}
      <h3 className="mt-4 mb-2 text-sm font-semibold">Połączenia ({polaczenia.length})</h3>
      {polaczenia.length === 0 ? <p className="text-sm text-pomocniczy">Brak połączeń.</p> : (
        <ul className="space-y-2 text-sm">
          {polaczenia.map((p) => (
            <li key={p.id} className="rounded-xl border border-ramka p-2">
              <span className="text-pomocniczy">{dataGodzina(p.rozpoczeto)}</span> · {p.kierunek === "z_panelu" ? "z panelu" : "przez numer pośredniczący"} ·{" "}
              <Odznaka rodzaj={p.odebrane ? "ok" : KONCOWE.includes(p.status) ? "blad" : "weryfikacja"}>{ETYKIETY_POLACZENIA[p.status]}</Odznaka>
              {p.odebrane && <> · {czasRozmowy(p.czasSekund)}</>}{p.nagrywane && <> · nagrywane</>} {p.demo && <Demo />}
              {atrapa && !KONCOWE.includes(p.status) && <SymulacjaPolaczenia numer={numer} polaczenieId={p.id} />}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
