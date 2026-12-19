import { Kafel, Tabela, TytulPanelu } from "@/components/panel/Powloka";
import { Sekcja } from "@/components/panel/nadzor/Wspolne";
import { Odznaka } from "@/components/ui/Odznaka";
import { bazaDostepna, db } from "@/lib/db";
import { wymagajRoli } from "@/lib/sesja";
import { dataGodzina } from "@/lib/format";
import { KLUCZ_USTAWIEN_SYSTEMU } from "@/lib/system/ustawienia";
import {
  czasPracyProcesu, nazwaSrodowiska, ostatnieBledy, stanKolejki, stanKopii, wczytajStanAlertow, wczytajStanKontroli, wczytajUstawieniaSystemu, wersjaAplikacji,
} from "@/lib/system/serwer";
import { UruchomKontrole, UstawieniaKontroli } from "./Formularze";

export const dynamic = "force-dynamic";

const rozmiar = (b: number | null) => (b == null ? "—" : b >= 1_048_576 ? `${(b / 1_048_576).toFixed(1).replace(".", ",")} MB` : `${Math.ceil(b / 1024)} kB`);
function czasPracy(sek: number) {
  const d = Math.floor(sek / 86_400), h = Math.floor((sek % 86_400) / 3600), m = Math.floor((sek % 3600) / 60);
  return d ? `${d} d ${h} h` : h ? `${h} h ${m} min` : `${m} min`;
}

export default async function System() {
  await wymagajRoli("admin");
  const { sek: uptime, start } = czasPracyProcesu();
  const naglowek = (
    <>
      <TytulPanelu tytul="System" opis="Wersja, czas pracy, kopie zapasowe, test odtworzenia, ostatnie błędy serwera i zadania kontrolne. Publiczne /api/zdrowie pokazuje tylko ok i stan – szczegóły są tutaj (albo w /api/zdrowie z nagłówkiem CRON_SECRET)." />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kafel etykieta="Wersja (commit)" wartosc={<code>{wersjaAplikacji()}</code>} opis={`Środowisko: ${nazwaSrodowiska()}`} />
        <Kafel etykieta="Czas pracy" wartosc={czasPracy(uptime)} opis={`od ${dataGodzina(start)}`} />
        <Kafel etykieta="Tryb demo" wartosc={process.env.DEMO_MODE === "true" ? "włączony" : "wyłączony"} opis={process.env.NOINDEX === "true" ? "NOINDEX: serwis nieindeksowany" : "NOINDEX wyłączony (indeksowanie)"} />
        <Kafel etykieta="Baza danych" wartosc={bazaDostepna() ? "skonfigurowana" : "brak"} />
      </div>
    </>
  );
  if (!bazaDostepna()) return <>{naglowek}<p className="karta p-6 text-pomocniczy">Brak połączenia z bazą danych.</p></>;

  const [{ kopia, test }, kolejka, bledy, u, wpis, kontrole, alerty, otwarte] = await Promise.all([
    stanKopii(), stanKolejki(), ostatnieBledy(30), wczytajUstawieniaSystemu(), db().konfiguracja.findUnique({ where: { klucz: KLUCZ_USTAWIEN_SYSTEMU } }),
    wczytajStanKontroli(), wczytajStanAlertow(), db().uwagaKontrolna.groupBy({ by: ["rodzaj"], where: { status: "OTWARTA" }, _count: { _all: true } }),
  ]);
  const ileOtwartych = (r: string) => otwarte.find((o) => o.rodzaj === r)?._count._all ?? 0;
  const brakKatalogu = <span className="text-pomocniczy">nie dotyczy (brak KATALOG_STANU_KOPII – środowisko lokalne)</span>;
  const listaAlertow = Object.entries(alerty);

  return (
    <>
      {naglowek}
      <Sekcja tytul="Kopie zapasowe" opis="Kopię robi kontener „kopie” raz na dobę; test odtworzenia – deploy/test-odtworzenia.sh (cron hosta, raz w tygodniu).">
        <Tabela naglowki={["Co", "Kiedy", "Szczegóły", "Stan"]}>
          <tr>
            <td className="px-4 py-3 font-semibold">Ostatnia kopia</td>
            {kopia === undefined ? <td colSpan={3} className="px-4 py-3">{brakKatalogu}</td> : kopia ? (
              <>
                <td className="px-4 py-3 whitespace-nowrap">{dataGodzina(kopia.kiedy)}</td>
                <td className="px-4 py-3">{kopia.plikBazy} ({rozmiar(kopia.rozmiarBazy)}){kopia.plikPlikow ? `, ${kopia.plikPlikow} (${rozmiar(kopia.rozmiarPlikow)})` : ""}</td>
                <td className="px-4 py-3">{alerty.kopia ? <Odznaka rodzaj="blad">za stara</Odznaka> : <Odznaka rodzaj="ok">w porządku</Odznaka>}</td>
              </>
            ) : <td colSpan={3} className="px-4 py-3"><Odznaka rodzaj="blad">brak informacji o kopii</Odznaka></td>}
          </tr>
          <tr>
            <td className="px-4 py-3 font-semibold">Test odtworzenia</td>
            {test === undefined ? <td colSpan={3} className="px-4 py-3">{brakKatalogu}</td> : test ? (
              <>
                <td className="px-4 py-3 whitespace-nowrap">{dataGodzina(test.kiedy)}</td>
                <td className="px-4 py-3">{test.plik ?? "—"}: tabel {test.tabele ?? "—"}, wierszy {test.wiersze ?? "—"}{test.komunikat ? ` – ${test.komunikat}` : ""}</td>
                <td className="px-4 py-3">{test.wynik === "ok" ? <Odznaka rodzaj="ok">udany</Odznaka> : <Odznaka rodzaj="blad">nieudany</Odznaka>}</td>
              </>
            ) : <td colSpan={3} className="px-4 py-3"><Odznaka rodzaj="weryfikacja">jeszcze nie uruchomiony</Odznaka></td>}
          </tr>
        </Tabela>
      </Sekcja>

      <Sekcja tytul="Kolejka i alerty" opis="Alerty: e-mail przez adapter (atrapa – skrzynka nadawcza w panelu, dopóki brak dostawcy) i webhook ALERT_WEBHOOK_URL, jeśli ustawiony.">
        <div className="grid gap-4 sm:grid-cols-3">
          <Kafel etykieta="Zaległe wysyłki" wartosc={kolejka.zalegle} opis={kolejka.najstarszaMin != null ? `najstarsza czeka ${kolejka.najstarszaMin} min` : "kolejka pusta"} />
          <Kafel etykieta="Webhook alertów" wartosc={process.env.ALERT_WEBHOOK_URL ? "ustawiony" : "brak"} />
          <Kafel etykieta="E-mail alertów" wartosc={u.alertEmail || process.env.EMAIL_AWARYJNY ? "ustawiony" : "brak"} opis={u.alertEmail ? "z panelu" : process.env.EMAIL_AWARYJNY ? "EMAIL_AWARYJNY" : "uzupełnij poniżej"} />
        </div>
        {listaAlertow.length > 0 && (
          <ul className="mt-4 space-y-2">
            {listaAlertow.map(([k, v]) => <li key={k} className="rounded-xl bg-red-50 px-4 py-2 text-sm text-red-800"><strong>{k}</strong>: {v.opis} (od {dataGodzina(v.od)})</li>)}
          </ul>
        )}
      </Sekcja>

      <Sekcja tytul="Ostatnie błędy serwera" opis="Bez danych osobowych: wzorzec trasy, rodzaj błędu, oczyszczony komunikat. Identyfikator żądania pozwala znaleźć wpis w logu (docker compose logs aplikacja). Wpisy starsze niż 30 dni są usuwane.">
        <Tabela naglowki={["Kiedy", "Trasa", "Błąd", "Id żądania / skrót"]}>
          {bledy.length === 0 && <tr><td colSpan={4} className="px-4 py-6 text-pomocniczy">Brak błędów.</td></tr>}
          {bledy.map((b) => (
            <tr key={b.id}>
              <td className="px-4 py-3 whitespace-nowrap">{dataGodzina(b.kiedy)}</td>
              <td className="px-4 py-3"><code className="text-xs">{b.metoda ? `${b.metoda} ` : ""}{b.trasa ?? "—"}</code></td>
              <td className="px-4 py-3"><strong>{b.rodzaj}</strong>{b.komunikat ? `: ${b.komunikat}` : ""}</td>
              <td className="px-4 py-3"><code className="text-xs break-all">{b.idZadania}{b.skrot ? ` / ${b.skrot}` : ""}</code></td>
            </tr>
          ))}
        </Tabela>
      </Sekcja>

      <Sekcja tytul="Zadania kontrolne" opis="Co godzinę (kontener „cron”): linki do dokumentów producentów, wiek cen, lista ZUM. Wyniki – na liście „Do weryfikacji”.">
        <Tabela naglowki={["Kontrola", "Ostatni przebieg", "Wynik", "Otwarte uwagi"]}>
          <tr>
            <td className="px-4 py-3 font-semibold">Linki producentów</td>
            <td className="px-4 py-3">{kontrole.linki ? dataGodzina(kontrole.linki.kiedy) : "—"}</td>
            <td className="px-4 py-3">{u.linkiCoIleDni == null ? "wyłączona" : kontrole.linki ? `sprawdzono ${kontrole.linki.sprawdzono}, problemy ${kontrole.linki.bledy}` : "—"}</td>
            <td className="px-4 py-3">{ileOtwartych("LINK_DOKUMENTU")}</td>
          </tr>
          <tr>
            <td className="px-4 py-3 font-semibold">Wiek cen</td>
            <td className="px-4 py-3">{kontrole.ceny ? dataGodzina(kontrole.ceny.kiedy) : "—"}</td>
            <td className="px-4 py-3">{u.cenyMaksWiekDni == null ? "wyłączona (próg nieustawiony)" : kontrole.ceny ? `wiekowe: ${kontrole.ceny.wiekowe}` : "—"}</td>
            <td className="px-4 py-3">{ileOtwartych("WIEK_CENY")}</td>
          </tr>
          <tr>
            <td className="px-4 py-3 font-semibold">Lista ZUM</td>
            <td className="px-4 py-3">{kontrole.zum ? dataGodzina(kontrole.zum.kiedy) : "—"}</td>
            <td className="px-4 py-3">{!u.zumWlaczone ? "wyłączona" : kontrole.zum?.uwaga ?? (kontrole.zum ? `rozbieżności: ${kontrole.zum.rozbieznosci}` : "—")}</td>
            <td className="px-4 py-3">{ileOtwartych("LISTA_ZUM")}</td>
          </tr>
        </Tabela>
        <p className="mt-3 text-sm text-pomocniczy">Źródło listy ZUM: <Odznaka rodzaj="weryfikacja">do wskazania przez właściciela</Odznaka> – do tego czasu adapter-atrapa i kontrola ZUM jest pomijana.</p>
        <div className="mt-4"><UruchomKontrole /></div>
      </Sekcja>

      <Sekcja tytul="Ustawienia kontroli i alertów">
        <UstawieniaKontroli u={u} zatwierdzil={wpis?.zatwierdzil ?? null} />
      </Sekcja>
    </>
  );
}
