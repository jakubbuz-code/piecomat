import { db } from "@/lib/db";
import { Demo, DoWeryfikacji, Odznaka } from "@/components/ui/Odznaka";
import { dataGodzina } from "@/lib/format";
import { dzienWarszawa } from "@/lib/strefaCzasowa";
import { trybDemo } from "@/lib/portfel/tryb";
import { wczytajCentralke, wczytajPomostowe } from "@/lib/centralka/baza";
import { formatNumeru, numerPiecomatu, operatorVoip } from "@/lib/centralka/operator";
import { POWODY_STRACONEGO, stanProb } from "@/lib/centralka/pomostowe";
import { nagrywajPolaczenie } from "@/lib/centralka/ustawienia";
import { czasRozmowy, ETYKIETY_POLACZENIA, KONCOWE } from "@/lib/centralka/zdarzenia";
import { KontaktStracony, Odliczanie, SpotkanieUmowione, ZadzwonDoKlienta } from "./FormularzePomostowe";
import { SymulacjaPolaczenia } from "./FormularzeCentralki";

const KIERUNEK: Record<string, string> = { z_panelu: "Ty → klient", przychodzace: "klient oddzwonił", przez_numer: "numer pośredniczący" };

/**
 * Karta połączeń pomostowych w zapytaniu instalatora: licznik do terminu, „Zadzwoń do klienta” (numer klienta ukryty –
 * łączy operator z numeru Piecomatu), historia prób z odsłuchem własnych nagrań i wynik: „Spotkanie umówione” albo
 * „Kontakt stracony”. Projektowana pod telefon: pełna szerokość, duże przyciski, karta na górze strony.
 */
export async function KartaPomostowa({ zapytanieId, instalatorId, numer, przedSpotkaniem }: { zapytanieId: string; instalatorId: string; numer: string; przedSpotkaniem: boolean }) {
  const [pom, c, przydzial, firma] = await Promise.all([
    wczytajPomostowe(db()),
    wczytajCentralke(db()),
    db().przydzialZapytania.findFirst({ where: { zapytanieId, instalatorId, wynik: "AKTYWNY" } }),
    db().instalator.findUnique({ where: { id: instalatorId }, select: { telefon: true, zablokowanoPrzydzialy: true } }),
  ]);
  if (!pom.wlaczony) return null;
  const [polaczenia, spotkanie] = await Promise.all([
    db().polaczenieTelefoniczne.findMany({ where: { zapytanieId, instalatorId }, orderBy: { rozpoczeto: "desc" }, take: 30 }),
    db().wynikKontaktu.findFirst({ where: { zapytanieId, instalatorId, wynik: "SPOTKANIE_UMOWIONE" }, orderBy: { utworzono: "desc" } }),
  ]);
  const wPrzydziale = polaczenia.filter((p) => !przydzial || p.przydzialId === przydzial.id || p.kierunek === "przychodzace");
  const stan = stanProb(wPrzydziale.map((p) => ({ rozpoczeto: p.rozpoczeto, odebrane: p.odebrane, kierunek: p.kierunek, zakonczona: KONCOWE.includes(p.status) })), pom);
  const operator = operatorVoip();
  const numerP = numerPiecomatu();
  const demo = operator.atrapa && trybDemo();
  const powodNieaktywny = !c.wlaczony ? "Centralka jest wyłączona przez nadzór."
    : firma?.zablokowanoPrzydzialy ? "Przydziały Twojej firmy są zablokowane przez nadzór."
    : !numerP && !demo ? "Numer Piecomatu nie jest jeszcze ustawiony (do weryfikacji)."
    : !/^(\+48|0048)?\d{9}$/.test((firma?.telefon ?? "").replace(/[\s\-().]/g, "")) ? "Uzupełnij numer telefonu firmy w zakładce „Firma” – centralka dzwoni najpierw na ten numer."
    : null;
  const termin = przydzial?.termin ?? null;
  return (
    <section className="karta border-2 border-zar/30 p-4 sm:p-5" aria-labelledby="karta-pomostowa">
      <h2 id="karta-pomostowa" className="mb-1 flex flex-wrap items-center gap-2 text-lg">Kontakt z klientem {operator.atrapa && <Demo />}</h2>
      {przedSpotkaniem && termin && (
        <p className="mb-3 rounded-xl bg-amber-50 px-3 py-3 text-amber-900">
          <span className="block text-sm">Umów spotkanie do <strong>{dataGodzina(termin)}</strong></span>
          <span className="block text-2xl font-bold tabular-nums">zostało: <Odliczanie termin={termin.toISOString()} /></span>
          <span className="block text-xs">Po terminie zapytanie przejdzie do kolejnej firmy.</span>
        </p>
      )}
      {spotkanie?.terminSpotkania && (
        <p className="mb-3 rounded-xl bg-emerald-50 px-3 py-3 text-emerald-900">
          <span className="block text-sm">Spotkanie umówione</span>
          <span className="block text-xl font-bold">{dataGodzina(spotkanie.terminSpotkania)}</span>
          {spotkanie.wizytaPotwierdzona != null && <span className="block text-xs">Klient {spotkanie.wizytaPotwierdzona ? "potwierdził wizytę" : "zgłosił, że wizyty nie było"}.</span>}
        </p>
      )}
      <p className="mb-2 text-sm">Numer klienta jest ukryty. Centralka dzwoni najpierw do Ciebie, a po odebraniu łączy z klientem – klient widzi numer Piecomatu{numerP ? <> <strong>{formatNumeru(numerP)}</strong></> : <> (<DoWeryfikacji />)</>}.</p>
      {nagrywajPolaczenie(c) && <p className="mb-3 rounded-xl bg-popiol px-3 py-2 text-xs">Rozmowy są nagrywane. Obie strony usłyszą: „{c.komunikatNagrywania}”</p>}
      {przedSpotkaniem && <ZadzwonDoKlienta numer={numer} aktywny={!powodNieaktywny} powod={powodNieaktywny} />}

      <h3 className="mt-4 mb-2 text-sm font-semibold">Próby połączeń ({polaczenia.length})</h3>
      {przedSpotkaniem && (
        <p className="mb-2 text-xs text-pomocniczy">
          Liczone próby: <strong>{stan.liczone} z {pom.minProb}</strong> (odstęp min. {pom.odstepProbMin} min){stan.brakuje > 0 && stan.nastepnaLiczonaOd ? ` · następna liczona od ${dataGodzina(stan.nastepnaLiczonaOd)}` : ""}.
        </p>
      )}
      {polaczenia.length === 0 ? <p className="text-sm text-pomocniczy">Jeszcze nie dzwoniłeś.</p> : (
        <ul className="space-y-2 text-sm">
          {polaczenia.map((p) => (
            <li key={p.id} className="rounded-xl border border-ramka p-3">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="font-semibold tabular-nums">{dataGodzina(p.rozpoczeto)}</span>
                <span className="text-pomocniczy">{KIERUNEK[p.kierunek] ?? p.kierunek}</span>
                <Odznaka rodzaj={p.odebrane ? "ok" : KONCOWE.includes(p.status) ? "blad" : "weryfikacja"}>{ETYKIETY_POLACZENIA[p.status]}</Odznaka>
                {p.odebrane && <span>{czasRozmowy(p.czasSekund)}</span>}
                {p.demo && <Demo />}
              </div>
              {p.nagranieUrl && (
                <audio controls preload="none" className="mt-2 w-full" src={`/api/centralka/nagrania/${p.id}`} aria-label={`Nagranie rozmowy z ${dataGodzina(p.rozpoczeto)}`} />
              )}
              {p.nagranieUsunieto && <p className="mt-1 text-xs text-pomocniczy">Nagranie usunięte {dataGodzina(p.nagranieUsunieto)}.</p>}
              {operator.atrapa && !KONCOWE.includes(p.status) && <SymulacjaPolaczenia numer={numer} polaczenieId={p.id} />}
            </li>
          ))}
        </ul>
      )}

      {przedSpotkaniem && (
        <div className="mt-5 grid gap-5 border-t border-ramka pt-4 sm:grid-cols-2">
          <div>
            <h3 className="mb-2 font-semibold">Spotkanie umówione</h3>
            <SpotkanieUmowione numer={numer} mozna={stan.odebrana} minTermin={`${dzienWarszawa()}T00:00`} />
          </div>
          <div>
            <h3 className="mb-2 font-semibold">Kontakt stracony</h3>
            <KontaktStracony numer={numer} powody={Object.entries(POWODY_STRACONEGO)} probySpelnione={stan.brakuje === 0} odebrana={stan.odebrana} />
          </div>
        </div>
      )}
    </section>
  );
}
