import Link from "next/link";
import { Tabela } from "@/components/panel/Powloka";
import { Sekcja } from "@/components/panel/nadzor/Wspolne";
import { FormularzAkcji } from "@/components/panel/portfel/FormularzAkcji";
import { TabelaWskaznikow } from "@/components/panel/WskaznikiWiarygodnosci";
import { Demo, DoWeryfikacji, Odznaka } from "@/components/ui/Odznaka";
import { db } from "@/lib/db";
import { dataGodzina } from "@/lib/format";
import { wczytajPomostowe } from "@/lib/centralka/baza";
import { formatNumeru, numerPiecomatu, operatorPolaczen, sekretOperatoraZeSrodowiska } from "@/lib/centralka/operator";
import { ETYKIETY_TRYBU, POWODY_STRACONEGO, TRYBY_ROZLICZENIA, type PowodStraconego } from "@/lib/centralka/pomostowe";
import { wskaznikiZBazy } from "@/lib/centralka/pomostoweBaza";
import { czasRozmowy, ETYKIETY_POLACZENIA } from "@/lib/centralka/zdarzenia";
import { TabelaPotwierdzen } from "@/components/panel/nadzor/PotwierdzeniaKlientow";
import { WAZNOSC_POTWIERDZENIA_GODZ } from "@/lib/centralka/potwierdzenie";
import { sprzecznoscAkcja, zapiszPomostoweAkcja, zdejmijBlokadeAkcja } from "@/app/(panele)/panel/centralka/akcje";

const KIERUNEK: Record<string, string> = { z_panelu: "instalator → klient", przychodzace: "klient oddzwonił", przez_numer: "numer pośredniczący" };

/** Dane sekcji (poza renderem – Date.now). */
async function dane() {
  const od = new Date(Date.now() - 90 * 86_400_000);
  return Promise.all([
    wczytajPomostowe(db()),
    db().konfiguracja.findUnique({ where: { klucz: "centralka.pomostowe" }, select: { zatwierdzil: true, zmieniono: true } }),
    db().polaczenieTelefoniczne.findMany({ where: { rozpoczeto: { gte: od } }, orderBy: { rozpoczeto: "desc" }, take: 60, include: { zapytanie: { select: { numer: true } }, sprzecznosc: true } }),
    db().wynikKontaktu.findMany({ where: { utworzono: { gte: od }, wynik: "KONTAKT_STRACONY" }, select: { zapytanieId: true, instalatorId: true, powod: true } }),
    db().zapytanie.findMany({ where: { status: "DO_RECZNEGO_PRZYDZIALU" }, orderBy: { utworzono: "asc" }, take: 50, include: { wynikiKontaktu: { select: { wynik: true, powod: true, instalatorId: true } }, przydzialy: { select: { instalatorId: true, wynik: true } } } }),
    db().instalator.findMany({ select: { id: true, nazwa: true, zablokowanoPrzydzialy: true, powodBlokady: true } }),
    wskaznikiZBazy(od),
    db().potwierdzenieKlienta.findMany({
      where: { OR: [{ spor: true, rozpatrzono: null }, { podejrzenieObejscia: true, rozpatrzono: null }, { wyslano: { gte: new Date(Date.now() - 14 * 86_400_000) } }] },
      orderBy: [{ odpowiedziano: { sort: "desc", nulls: "last" } }, { wyslano: "desc" }], take: 60,
      include: { wynikKontaktu: { select: { zapytanie: { select: { numer: true } }, instalator: { select: { nazwa: true } } } } },
    }),
    new Date(),
  ]);
}

const pole = "pole min-h-10";

/** Panel nadzoru – połączenia pomostowe: ustawienia, kolejka konsultanta, wskaźniki, odsłuch i sprzeczności. */
export async function SekcjePomostowe() {
  const [u, wpis, polaczenia, straconeWyniki, kolejka, firmy, wsk, potwierdzenia, teraz] = await dane();
  const zgloszenia = potwierdzenia.filter((p) => (p.spor || p.podejrzenieObejscia) && !p.rozpatrzono).length;
  const nazwa = new Map(firmy.map((f) => [f.id, f.nazwa]));
  const stracone = new Set(straconeWyniki.map((w) => `${w.zapytanieId}:${w.instalatorId}`));
  const zablokowane = firmy.filter((f) => f.zablokowanoPrzydzialy);
  const numer = numerPiecomatu();
  const operator = operatorPolaczen();
  return (
    <>
      <Sekcja tytul="Połączenia pomostowe – ustawienia" opis="Jeden numer Piecomatu: instalator dzwoni z panelu (nie widzi numeru klienta), ma termin na umówienie spotkania; „kontakt stracony” przekazuje zapytanie dalej. Wartości startowe do potwierdzenia przez Kubę.">
        <div className="karta mb-4 grid gap-2 p-4 text-sm sm:grid-cols-3">
          <p>Numer Piecomatu: {numer ? <strong>{formatNumeru(numer)}</strong> : <DoWeryfikacji />} <span className="block text-xs text-pomocniczy">zmienna NUMER_PIECOMATU</span></p>
          <p>Operator: <strong>{operator.nazwa}</strong> {operator.atrapa && <Demo />}<span className="block text-xs text-pomocniczy">zmienna OPERATOR_POLACZEN</span></p>
          <p>Sekret webhooków: {sekretOperatoraZeSrodowiska() ? <Odznaka rodzaj="ok">ze zmiennej środowiskowej</Odznaka> : <Odznaka rodzaj="neutralna">z ustawień centralki</Odznaka>}<span className="block text-xs text-pomocniczy">OPERATOR_POLACZEN_SEKRET</span></p>
        </div>
        <FormularzAkcji akcja={zapiszPomostoweAkcja} przycisk="Zapisz ustawienia połączeń pomostowych" className="karta space-y-4 p-5">
          <label className="flex items-center gap-3 font-semibold"><input type="checkbox" name="wlaczony" defaultChecked={u.wlaczony} className="h-5 w-5" /> Połączenia pomostowe włączone</label>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div><label className="etykieta" htmlFor="terminGodz">Termin na umówienie spotkania [h]</label><input id="terminGodz" name="terminGodz" type="number" min={1} max={336} required defaultValue={u.terminGodz} className={pole} /></div>
            <div><label className="etykieta" htmlFor="minProb">Min. prób przed „kontakt stracony”</label><input id="minProb" name="minProb" type="number" min={1} max={20} required defaultValue={u.minProb} className={pole} /></div>
            <div><label className="etykieta" htmlFor="odstepProbMin">Odstęp między próbami [min]</label><input id="odstepProbMin" name="odstepProbMin" type="number" min={0} max={1440} required defaultValue={u.odstepProbMin} className={pole} /></div>
            <div><label className="etykieta" htmlFor="maksPrzekazan">Limit przekazań (potem konsultant)</label><input id="maksPrzekazan" name="maksPrzekazan" type="number" min={0} max={10} required defaultValue={u.maksPrzekazan} className={pole} /></div>
            <div className="sm:col-span-2"><label className="etykieta" htmlFor="trybRozliczeniaLeada">Tryb rozliczenia leada</label>
              <select id="trybRozliczeniaLeada" name="trybRozliczeniaLeada" defaultValue={u.trybRozliczeniaLeada} className={pole}>
                {TRYBY_ROZLICZENIA.map((t) => <option key={t} value={t}>{ETYKIETY_TRYBU[t]}</option>)}
              </select>
              <p className="mt-1 text-xs text-pomocniczy">Kwota opłaty – z cennika portfela (stawka ogólna albo firmy). Rekomendacja: „za spotkanie”, decyzja Kuby.</p></div>
            <div><label className="etykieta" htmlFor="minSekundRozmowy">„Za rozmowę”: min. czas rozmowy [s]</label><input id="minSekundRozmowy" name="minSekundRozmowy" type="number" min={1} max={3600} defaultValue={u.minSekundRozmowy ?? ""} placeholder="do weryfikacji" className={pole} /></div>
            <div><label className="etykieta" htmlFor="okresNagranDni">Okres przechowywania nagrań [dni]</label><input id="okresNagranDni" name="okresNagranDni" type="number" min={1} max={3650} defaultValue={u.okresNagranDni ?? ""} placeholder="do ustalenia z IOD" className={pole} />
              <p className="mt-1 text-xs text-pomocniczy">Puste = nagrania nie są kasowane automatycznie.</p></div>
            <div><label className="etykieta" htmlFor="dniDoAnkiety">„Czy instalator był?” – dni po spotkaniu</label><input id="dniDoAnkiety" name="dniDoAnkiety" type="number" min={1} max={60} defaultValue={u.dniDoAnkiety ?? ""} placeholder="puste = nie pytaj" className={pole} /></div>
            <div><label className="etykieta" htmlFor="progOstrzezenia">Sprzeczności: próg ostrzeżenia</label><input id="progOstrzezenia" name="progOstrzezenia" type="number" min={1} max={20} required defaultValue={u.progOstrzezenia} className={pole} /></div>
            <div><label className="etykieta" htmlFor="progBlokady">Sprzeczności: próg blokady przydziałów</label><input id="progBlokady" name="progBlokady" type="number" min={1} max={20} defaultValue={u.progBlokady ?? ""} placeholder="puste = bez blokady" className={pole} /></div>
          </div>
          <p className="text-xs text-pomocniczy">Komunikat o nagrywaniu i włączenie nagrywania – w ustawieniach centralki powyżej.{wpis?.zatwierdzil ? ` Ostatnia zmiana: ${wpis.zatwierdzil}, ${dataGodzina(wpis.zmieniono)}.` : " Wartości domyślne (bez zapisu)."}</p>
        </FormularzAkcji>
      </Sekcja>

      <Sekcja tytul={`Kolejka konsultanta (${kolejka.length})`} opis={`Zapytania po wyczerpaniu limitu przekazań (${u.maksPrzekazan}) albo bez kandydatów w regionie. Konsultant dzwoni do klienta i przydziela ręcznie.`}>
        <Tabela naglowki={["Zapytanie", "Złożone", "Powiat", "Historia firm"]}>
          {kolejka.length === 0 && <tr><td colSpan={4} className="px-4 py-6 text-pomocniczy">Kolejka pusta.</td></tr>}
          {kolejka.map((z) => (
            <tr key={z.id}>
              <td className="px-4 py-3"><Link className="link" href={`/panel/zapytania/${z.numer}`}>{z.numer}</Link> {z.demo && <Demo />}</td>
              <td className="px-4 py-3 whitespace-nowrap">{dataGodzina(z.utworzono)}</td>
              <td className="px-4 py-3">{z.powiat ?? "—"}</td>
              <td className="px-4 py-3 text-xs">{z.przydzialy.length === 0 ? "brak firm w regionie" : z.przydzialy.map((p, i) => {
                const w = z.wynikiKontaktu.find((x) => x.instalatorId === p.instalatorId);
                return <span key={i} className="mr-2 inline-block">{nazwa.get(p.instalatorId) ?? p.instalatorId}: {w?.powod ? POWODY_STRACONEGO[w.powod as PowodStraconego] ?? w.powod : p.wynik.toLowerCase()}</span>;
              })}</td>
            </tr>
          ))}
        </Tabela>
      </Sekcja>

      <Sekcja tytul="Wskaźniki wiarygodności firm (90 dni)" opis="Odsetek umówionych spotkań i straconych kontaktów wśród zakończonych przydziałów, średni czas od przydziału do pierwszej próby, średnia liczba prób, odpowiedzi klientów „Czy instalator był?” i sprzeczności po odsłuchu.">
        <TabelaWskaznikow lista={wsk} nazwa={nazwa} />
        {zablokowane.length > 0 && (
          <div className="mt-4 space-y-3">
            <h3 className="text-sm font-semibold">Firmy z blokadą przydziałów</h3>
            {zablokowane.map((f) => (
              <div key={f.id} className="karta p-4 text-sm">
                <p><strong>{f.nazwa}</strong> – od {dataGodzina(f.zablokowanoPrzydzialy!)}{f.powodBlokady ? ` (${f.powodBlokady})` : ""}</p>
                <FormularzAkcji akcja={zdejmijBlokadeAkcja.bind(null, f.id)} przycisk="Zdejmij blokadę" drugi className="mt-2 space-y-2">
                  <label className="etykieta" htmlFor={`uz-${f.id}`}>Uzasadnienie</label>
                  <input id={`uz-${f.id}`} name="uzasadnienie" required minLength={5} className={pole} />
                </FormularzAkcji>
              </div>
            ))}
          </div>
        )}
      </Sekcja>

      <Sekcja tytul={`Potwierdzenia klientów – zgłoszenia do rozpatrzenia: ${zgloszenia}`} opis={`Po „spotkanie umówione” klient potwierdza termin oględzin (NIE = spór, opłata wstrzymana do rozpatrzenia). Po „kontakt stracony” klient odpowiada, czy firma się kontaktowała („umówiliśmy się” = podejrzenie obejścia). Link jednorazowy, ważny ${WAZNOSC_POTWIERDZENIA_GODZ} h (do potwierdzenia przez Kubę). Lista: otwarte zgłoszenia i pytania z 14 dni.`}>
        <TabelaPotwierdzen teraz={teraz} lista={potwierdzenia.map((p) => ({ ...p, numer: p.wynikKontaktu.zapytanie.numer, firma: p.wynikKontaktu.instalator.nazwa }))} />
      </Sekcja>

      <Sekcja tytul="Połączenia – odsłuch i sprzeczności" opis="Sprzeczność: firma oznaczyła „kontakt stracony”, a nagranie wskazuje umówienie spotkania. Od progu ostrzeżenia firma dostaje e-mail, od progu blokady – nie dostaje nowych przydziałów. Każdy odsłuch zapisuje się w logu audytu.">
        <ul className="space-y-3">
          {polaczenia.length === 0 && <li className="karta p-4 text-sm text-pomocniczy">Brak połączeń.</li>}
          {polaczenia.map((p) => {
            const straconyPrzezFirme = stracone.has(`${p.zapytanieId}:${p.instalatorId}`);
            return (
              <li key={p.id} className="karta p-4 text-sm">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="tabular-nums">{dataGodzina(p.rozpoczeto)}</span>
                  <Link className="link" href={`/panel/zapytania/${p.zapytanie.numer}`}>{p.zapytanie.numer}</Link>
                  <span>{nazwa.get(p.instalatorId)}</span>
                  <span className="text-pomocniczy">{KIERUNEK[p.kierunek] ?? p.kierunek}</span>
                  <Odznaka rodzaj={p.odebrane ? "ok" : "neutralna"}>{ETYKIETY_POLACZENIA[p.status]}</Odznaka>
                  {p.odebrane && <span>{czasRozmowy(p.czasSekund)}</span>}
                  {straconyPrzezFirme && <Odznaka rodzaj="weryfikacja">firma: kontakt stracony</Odznaka>}
                  {p.sprzecznosc && <Odznaka rodzaj="blad">sprzeczność</Odznaka>}
                  {p.demo && <Demo />}
                </div>
                {p.nagranieUrl ? <audio controls preload="none" className="mt-2 w-full max-w-md" src={`/api/centralka/nagrania/${p.id}`} aria-label="Nagranie rozmowy" />
                  : p.nagranieUsunieto ? <p className="mt-1 text-xs text-pomocniczy">Nagranie usunięte {dataGodzina(p.nagranieUsunieto)}.</p>
                  : p.nagrywane && p.odebrane ? <p className="mt-1 text-xs text-pomocniczy">Nagranie jeszcze niedostępne.</p> : null}
                {p.sprzecznosc ? <p className="mt-2 text-xs">Sprzeczność ({p.sprzecznosc.kto}, {dataGodzina(p.sprzecznosc.utworzono)}): {p.sprzecznosc.opis}</p>
                  : straconyPrzezFirme && p.odebrane && (
                    <details className="mt-2">
                      <summary className="cursor-pointer text-sm font-semibold">Oznacz sprzeczność</summary>
                      <FormularzAkcji akcja={sprzecznoscAkcja.bind(null, p.id)} przycisk="Zapisz sprzeczność" className="mt-2 space-y-2">
                        <label className="etykieta" htmlFor={`sp-${p.id}`}>Co wskazuje nagranie?</label>
                        <textarea id={`sp-${p.id}`} name="opis" required minLength={10} maxLength={2000} className="pole min-h-20" />
                      </FormularzAkcji>
                    </details>
                  )}
              </li>
            );
          })}
        </ul>
      </Sekcja>
    </>
  );
}
