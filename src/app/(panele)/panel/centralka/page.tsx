import Link from "next/link";
import { TytulPanelu, Tabela } from "@/components/panel/Powloka";
import { KomunikatDemo, Sekcja } from "@/components/panel/nadzor/Wspolne";
import { FormularzAkcji } from "@/components/panel/portfel/FormularzAkcji";
import { Demo, Odznaka } from "@/components/ui/Odznaka";
import { bazaDostepna, db } from "@/lib/db";
import { dataGodzina } from "@/lib/format";
import { wymagajRoli } from "@/lib/sesja";
import { wczytajCentralke } from "@/lib/centralka/baza";
import { operatorVoip } from "@/lib/centralka/operator";
import { statystykiPolaczen, type StatystykaPolaczen } from "@/lib/centralka/statystyki";
import { czasRozmowy, ETYKIETY_POLACZENIA } from "@/lib/centralka/zdarzenia";
import { nowySekretWebhooka, zapiszCentralke } from "./akcje";

export const dynamic = "force-dynamic";

/** Dane z ostatnich 90 dni (poza renderem – Date.now). */
async function dane() {
  const od = new Date(Date.now() - 90 * 86_400_000);
  return Promise.all([
    wczytajCentralke(db()),
    db().polaczenieTelefoniczne.findMany({ where: { rozpoczeto: { gte: od } }, orderBy: { rozpoczeto: "desc" }, include: { zapytanie: { select: { numer: true } } } }),
    db().zapytanie.findMany({ where: { przyjeto: { gte: od } }, select: { instalatorId: true, przyjeto: true, pierwszyKontakt: true, demo: true } }),
    db().instalator.findMany({ select: { id: true, nazwa: true } }),
    db().konfiguracja.findUnique({ where: { klucz: "centralka.ustawienia" } }),
  ]);
}

export default async function CentralkaNadzor() {
  await wymagajRoli("nadzor", "admin");
  const naglowek = <TytulPanelu tytul="Centralka Piecomatu" opis="Kontakt instalatora z klientem przez numer centralki (15j): połączenia z panelu, numery pośredniczące, zapis połączeń przy zapytaniu." />;
  if (!bazaDostepna()) return <>{naglowek}<KomunikatDemo>Centralka wymaga bazy danych.</KomunikatDemo></>;
  const [u, polaczenia, zapytania, firmy, wpis] = await dane();
  const nazwa = new Map(firmy.map((f) => [f.id, f.nazwa]));
  // Dane pokazowe (atrapa operatora, zapytania demo) nie mieszają się ze statystykami rzeczywistymi.
  const stat = statystykiPolaczen(polaczenia.filter((p) => !p.demo), zapytania.filter((z) => !z.demo));
  const statDemo = statystykiPolaczen(polaczenia.filter((p) => p.demo), zapytania.filter((z) => z.demo));
  const operator = operatorVoip();
  return (
    <>
      {naglowek}
      {operator.atrapa && <KomunikatDemo>Operator VoIP: atrapa (dostawca do wyboru). Żadne połączenie nie jest wykonywane, numery pośredniczące mają format +48 000… (nieistniejący). Połączenia z atrapy są oznaczone „demo”.</KomunikatDemo>}

      <Sekcja tytul="Ustawienia" opis="Moduł domyślnie wyłączony. Nagrywanie rozmów tylko jako opcja: wymaga komunikatu dla rozmówców i dopisuje zasady nagrywania do polityki prywatności.">
        <FormularzAkcji akcja={zapiszCentralke} przycisk="Zapisz ustawienia centralki" className="karta space-y-4 p-5">
          <label className="flex items-center gap-3 font-semibold"><input type="checkbox" name="wlaczony" defaultChecked={u.wlaczony} className="h-5 w-5" /> Centralka włączona</label>
          <label className="flex items-start gap-3 text-sm"><input type="checkbox" name="nagrywanie" defaultChecked={u.nagrywanie} className="mt-0.5 h-5 w-5" />
            <span><strong>Nagrywanie rozmów</strong><span className="block text-pomocniczy">Domyślnie wyłączone. Przed włączeniem sprawdź z prawnikiem podstawę prawną i okres przechowywania nagrań.</span></span></label>
          <div><label className="etykieta" htmlFor="komunikat">Komunikat dla rozmówców (odtwarzany przed połączeniem, gdy nagrywanie włączone)</label>
            <textarea id="komunikat" name="komunikat" className="pole min-h-20" maxLength={500} defaultValue={u.komunikatNagrywania} placeholder="Treść do ustalenia przez właściciela" /></div>
          {wpis?.zatwierdzil && <p className="text-xs text-pomocniczy">Ostatnia zmiana: {wpis.zatwierdzil}</p>}
        </FormularzAkcji>
      </Sekcja>

      <Sekcja tytul="Webhook statusu połączeń" opis="Operator wysyła zdarzenia (dzwoni, odebrane, nieodebrane, zakończone) na adres /api/centralka/webhook z podpisem HMAC-SHA256 w nagłówku X-Piecomat-Signature (t=…,v1=…). Bez sekretu webhook jest nieaktywny.">
        <div className="karta space-y-3 p-5 text-sm">
          <p>Sekret: {u.sekretWebhooka ? <Odznaka rodzaj="ok">ustawiony (zaszyfrowany)</Odznaka> : <Odznaka rodzaj="weryfikacja">brak – webhook nieaktywny</Odznaka>}</p>
          <FormularzAkcji akcja={nowySekretWebhooka} przycisk={u.sekretWebhooka ? "Wygeneruj nowy sekret (stary przestanie działać)" : "Wygeneruj sekret"} drugi className="space-y-2" />
        </div>
      </Sekcja>

      <Sekcja tytul="Statystyki (ostatnie 90 dni)" opis="Czas do pierwszego kontaktu: od przyjęcia zapytania do pierwszego odebranego połączenia instalatora z panelu (zasila raport czasu reakcji). Bez danych pokazowych.">
        <div className="mb-2"><Link className="link text-sm" href="/api/panel/raporty/polaczenia">Eksport połączeń (CSV)</Link></div>
        <TabelaStatystyk stat={stat} nazwa={nazwa} />
        {statDemo.length > 0 && (<>
          <h3 className="mt-6 mb-2 flex items-center gap-2 text-sm font-semibold">Dane pokazowe <Demo /></h3>
          <p className="mb-2 text-xs text-pomocniczy">Połączenia atrapy operatora i zapytania demo – liczone osobno, nie wchodzą do statystyk powyżej.</p>
          <TabelaStatystyk stat={statDemo} nazwa={nazwa} />
        </>)}
      </Sekcja>

      <Sekcja tytul="Ostatnie połączenia">
        <Tabela naglowki={["Kiedy", "Zapytanie", "Firma", "Kto", "Status", "Czas"]}>
          {polaczenia.length === 0 && <tr><td colSpan={6} className="px-4 py-6 text-pomocniczy">Brak połączeń.</td></tr>}
          {polaczenia.slice(0, 50).map((p) => (
            <tr key={p.id}>
              <td className="px-4 py-3 whitespace-nowrap">{dataGodzina(p.rozpoczeto)}</td>
              <td className="px-4 py-3"><Link className="link" href={`/panel/zapytania/${p.zapytanie.numer}`}>{p.zapytanie.numer}</Link></td>
              <td className="px-4 py-3">{nazwa.get(p.instalatorId)}</td>
              <td className="px-4 py-3">{p.kto}{p.kierunek === "przez_numer" ? " (numer pośredniczący)" : ""}</td>
              <td className="px-4 py-3"><Odznaka rodzaj={p.odebrane ? "ok" : "neutralna"}>{ETYKIETY_POLACZENIA[p.status]}</Odznaka> {p.nagrywane && "· nagrywane "}{p.demo && <Demo />}</td>
              <td className="px-4 py-3">{p.odebrane ? czasRozmowy(p.czasSekund) : "—"}</td>
            </tr>
          ))}
        </Tabela>
      </Sekcja>
    </>
  );
}

function TabelaStatystyk({ stat, nazwa }: { stat: StatystykaPolaczen[]; nazwa: Map<string, string> }) {
  return (
    <Tabela naglowki={["Firma", "Połączenia", "Odebrane", "Łączny czas", "Zapytania z kontaktem", "Mediana do 1. kontaktu"]}>
      {stat.length === 0 && <tr><td colSpan={6} className="px-4 py-6 text-pomocniczy">Brak połączeń.</td></tr>}
      {stat.map((s) => (
        <tr key={s.instalatorId}>
          <td className="px-4 py-3">{nazwa.get(s.instalatorId) ?? s.instalatorId}</td>
          <td className="px-4 py-3">{s.polaczenia}</td>
          <td className="px-4 py-3">{s.odebrane}{s.odsetekOdebranych != null && ` (${s.odsetekOdebranych}%)`}</td>
          <td className="px-4 py-3">{czasRozmowy(s.lacznieSekund)}</td>
          <td className="px-4 py-3">{s.zapytaniaZKontaktem}</td>
          <td className="px-4 py-3">{s.medianaDoKontaktuMin == null ? "—" : `${s.medianaDoKontaktuMin} min`}</td>
        </tr>
      ))}
    </Tabela>
  );
}
