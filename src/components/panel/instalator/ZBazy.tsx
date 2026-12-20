import Link from "next/link";
import { etykietaKategorii, etykietaPaliwa, etykietaOcieplenia, etykietaOgrzewania, etykietaRokuBudowy, etykietaTerminu, etykietaWersji } from "@/lib/etykiety";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { TytulPanelu, Tabela } from "@/components/panel/Powloka";
import { Odznaka } from "@/components/ui/Odznaka";
import { Ikona } from "@/components/ui/Ikona";
import { dataGodzina, kw, kwota } from "@/lib/format";
import { mocZZapytania } from "@/lib/leady/przyjmij";
import type { DotacjaLeada, WycenaLeada } from "@/lib/leady/typy";
import type { TypZapytania } from "@/generated/prisma/enums";
import { warunkiPrzyjecia } from "@/lib/zapytania/obsluga";
import { zlote } from "@/lib/portfel/ustawienia";
import type { StatusZapytania } from "@/generated/prisma/enums";
import { ETYKIETY_KONFIGURACJI, ETYKIETY_STATUSU, POWODY_NIEPOPRAWNEGO, STATUSY_PRACY, mozeOplacic, mozeZglosic, widocznyKontakt } from "@/lib/zapytania/przejscia";
import { ETYKIETY_STATUSU_PLIKU, mozeWyswietlic, plikiKlientaWidoczne } from "@/lib/pliki/dostep";
import { KontaktCentralka } from "./Centralka";
import { KartaPomostowa } from "./KartaPomostowa";
import { wczytajPomostowe } from "@/lib/centralka/baza";
import { wskaznikiZBazy } from "@/lib/centralka/pomostoweBaza";
import { KafelkiWskaznikow } from "@/components/panel/WskaznikiWiarygodnosci";
import { bezPrzyjecia as trybBezPrzyjecia } from "@/lib/centralka/pomostowe";
import { ETYKIETY_ZAMOWIENIA_KLIENTA, type WpisHistorii } from "@/lib/sprzedaz/reguly";
import { schematPozycjiBom } from "@/lib/hurtownie/zamowienia";
import { ObslugaPoPrzyjeciu } from "./ObslugaPoPrzyjeciu";
import { OcenaPliku, PrzyjmijOdrzuc, WeryfikacjaKonfiguracji, ZmianaStatusu, ZglosNiepoprawne } from "./FormularzeZapytania";

const POWODY_ODRZUCENIA = ["Poza obszarem działania", "Brak mocy przerobowych", "Kategoria poza ofertą", "Inny powód"];

const odznaka = (s: StatusZapytania) =>
  s === "WYGRANA" || s === "PRZYJETE" || s === "MONTAZ_ZAKONCZONY" ? "ok" : s === "PRZEGRANA" || s === "ODRZUCONE" || s === "WYGASLE" ? "blad" : s === "PRZYDZIELONE" ? "weryfikacja" : "neutralna";

/** Pozycje BOM do formularza poprawki (niepoprawne wpisy pomijane w podglądzie). */
const pozycjeBom = (bom: unknown) => (Array.isArray(bom) ? bom : []).map((b) => schematPozycjiBom.safeParse(b)).map((r) => (r.success ? { nazwa: r.data.nazwa, ilosc: r.data.ilosc, jednostka: r.data.jednostka, rodzaj: r.data.rodzaj } : null));

export const ETYKIETY_TYPU: Record<TypZapytania, string> = { WYCENA: "Wycena montażu", OGLEDZINY: "Prośba o oględziny", SPRAWDZENIE_OFERTY: "Sprawdzenie oferty" };

/** Moc i wycena z migawki zapytania (AUD-025) – widoczne przed przyjęciem, bez danych kontaktowych. */
const mocTekst = (z: { mocKw: number | null; wynikDoboru: unknown }) => {
  const m = mocZZapytania({ mocKw: z.mocKw, wynikDoboru: (z.wynikDoboru ?? null) as Record<string, unknown> | null });
  return m.kw != null ? kw(m.kw) : m.zakresKw ? `do weryfikacji (${kw(m.zakresKw[0])} – ${kw(m.zakresKw[1])})` : "do weryfikacji";
};
const sumaWyceny = (w: unknown) => kwota((w as WycenaLeada | null)?.sumaBrutto ?? null);

/** Granica okresu wskaźników (poza renderem – Date.now). */
const dniTemu = (dni: number) => new Date(Date.now() - dni * 86_400_000);

const czytelnie = (v: unknown) => (v == null || v === "" ? "brak danych" : v === "nie_wiem" ? "nie wiem" : String(v).replaceAll("_", " "));

/** Zapytania firmy zapisane w bazie (prawdziwe zgłoszenia z formularza). */
export async function ListaZBazy({ instalatorId }: { instalatorId: string }) {
  // Własne zapytania oraz te, które u tej firmy wygasły (instalator widzi, że wygasło; klient nie widzi przekazania).
  const lista = await db().zapytanie.findMany({
    where: { OR: [{ instalatorId }, { przydzialy: { some: { instalatorId, wynik: { in: ["WYGASLY", "STRACONY"] } } } }] },
    orderBy: { utworzono: "desc" }, take: 50, include: { zgloszenie: true },
  });
  const pom = await wczytajPomostowe(db());
  const [wsk, firma] = pom.wlaczony
    ? await Promise.all([wskaznikiZBazy(dniTemu(90), instalatorId), db().instalator.findUnique({ where: { id: instalatorId }, select: { zablokowanoPrzydzialy: true, powodBlokady: true } })])
    : [[], null];
  return (
    <section className="mb-8">
      {firma?.zablokowanoPrzydzialy && <p role="alert" className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800"><strong>Nowe przydziały zapytań są wstrzymane</strong> od {dataGodzina(firma.zablokowanoPrzydzialy)}{firma.powodBlokady ? ` (${firma.powodBlokady})` : ""}. Skontaktuj się z Piecomatem.</p>}
      {pom.wlaczony && (
        <div className="mb-6">
          <h2 className="mb-2 text-lg">Twoje wskaźniki (90 dni)</h2>
          <KafelkiWskaznikow w={wsk[0]} />
        </div>
      )}
      <h2 className="mb-3 text-lg">Zapytania z formularza ({lista.length})</h2>
      <Tabela naglowki={["Numer", "Data", "Rodzaj", "Kategoria", "Moc", "Wycena", "Lokalizacja", "Termin", "Status"]}>
        {lista.length === 0 && <tr><td colSpan={9} className="px-4 py-6 text-pomocniczy">Brak zapytań przydzielonych do Twojej firmy.</td></tr>}
        {lista.map((z) => (
          <tr key={z.id}>
            <td className="px-4 py-3 font-semibold"><Link className="link" href={`/instalator/zapytania/${z.numer}`}>{z.numer}</Link></td>
            <td className="px-4 py-3 whitespace-nowrap">{dataGodzina(z.utworzono)}</td>
            <td className="px-4 py-3">{ETYKIETY_TYPU[z.typZapytania]}</td>
            <td className="px-4 py-3">{etykietaKategorii(z.kategoria)}</td>
            <td className="px-4 py-3 whitespace-nowrap">{mocTekst(z)}</td>
            <td className="px-4 py-3 whitespace-nowrap">{sumaWyceny(z.wycena)}</td>
            <td className="px-4 py-3">{widocznyKontakt(z.status) && z.instalatorId === instalatorId ? `${z.kodPocztowy}, ` : ""}{z.gminaId ? `${z.gminaId}, ` : ""}{z.powiat ? `pow. ${z.powiat}` : "—"}</td>
            <td className="px-4 py-3">{etykietaTerminu(z.termin)}</td>
            <td className="px-4 py-3"><div className="flex flex-wrap gap-1">
              {z.instalatorId !== instalatorId ? <Odznaka rodzaj="blad">Przekazane dalej</Odznaka> : <Odznaka rodzaj={odznaka(z.status)}>{z.status === "PRZYDZIELONE" && trybBezPrzyjecia(pom) ? "Do kontaktu" : ETYKIETY_STATUSU[z.status]}</Odznaka>}
              {z.instalatorId === instalatorId && z.status === "PRZYDZIELONE" && z.terminPrzyjecia && <Odznaka rodzaj="weryfikacja">{pom.wlaczony ? "umów spotkanie do" : "przyjmij do"} {dataGodzina(z.terminPrzyjecia)}</Odznaka>}
              {z.zgloszenie && <Odznaka rodzaj="weryfikacja">zgłoszone</Odznaka>}
            </div></td>
          </tr>
        ))}
      </Tabela>
    </section>
  );
}

const STATUS_ZGLOSZENIA = { OCZEKUJE: ["czeka na decyzję nadzoru", "weryfikacja"], UZNANE: ["uznane", "ok"], ODRZUCONE: ["nieuznane", "blad"] } as const;

export async function SzczegolyZBazy({ instalatorId, numer }: { instalatorId: string; numer: string }) {
  const z = await db().zapytanie.findUnique({ where: { numer }, include: { zgloszenie: true, zamowienieKlienta: { select: { numer: true, status: true, historia: true } }, przydzialy: { where: { instalatorId } }, pliki: { where: { usunieto: null, status: { not: "CZERWONY" } }, orderBy: { utworzono: "asc" } } } });
  if (!z) notFound();
  if (z.instalatorId !== instalatorId) {
    const wygasl = z.przydzialy.find((p) => p.wynik === "WYGASLY" || p.wynik === "STRACONY");
    if (!wygasl) notFound();
    return (
      <>
        <Link href="/instalator" className="link mb-3 inline-flex items-center gap-1 text-sm"><Ikona nazwa="wstecz" className="h-4 w-4" /> Skrzynka zapytań</Link>
        <TytulPanelu tytul={`Zapytanie ${z.numer}`} opis={dataGodzina(z.utworzono)} akcje={<Odznaka rodzaj="blad">Wygasło</Odznaka>} />
        <p className="karta p-5 text-sm">{wygasl.wynik === "STRACONY" ? "Oznaczono „kontakt stracony”." : `Czas minął ${wygasl.termin ? dataGodzina(wygasl.termin) : ""}.`} Zapytanie przekazano dalej, dane klienta nie są już dostępne.</p>
      </>
    );
  }
  const kontakt = widocznyKontakt(z.status);
  const pom = await wczytajPomostowe(db());
  const bezPrzyj = trybBezPrzyjecia(pom);
  // Połączenia pomostowe: dane klienta po „spotkanie umówione” (tryb za_spotkanie / za_rozmowe) albo po przyjęciu.
  const poCzym = bezPrzyj ? "po umówieniu spotkania" : "po przyjęciu";
  const przedSpotkaniem = (["PRZYDZIELONE", "PRZYJETE", "KONTAKT"] as StatusZapytania[]).includes(z.status) && (bezPrzyj || z.status !== "PRZYDZIELONE");
  const warunki = z.status === "PRZYDZIELONE" ? await warunkiPrzyjecia(instalatorId) : null;
  const oplata = warunki?.cenaGrosze != null ? `${zlote(warunki.cenaGrosze)} zł` : null;
  // Pliki klienta (nawet nazwy i liczba) dopiero po przyjęciu – ta sama reguła co dane kontaktowe.
  const pliki = plikiKlientaWidoczne(z.status) ? z.pliki : null;
  const dom = (z.daneDomu ?? {}) as Record<string, unknown>;
  const historia = await db().logAudytu.findMany({ where: { obiekt: "Zapytanie", obiektId: z.id }, orderBy: { kiedy: "asc" } });
  const zglos = mozeZglosic(z.status, Boolean(z.zgloszenie));
  const statusyPracy = STATUSY_PRACY.filter((s) => s !== z.status).map((s) => [s, ETYKIETY_STATUSU[s]] as [string, string]);

  return (
    <>
      <Link href="/instalator" className="link mb-3 inline-flex items-center gap-1 text-sm"><Ikona nazwa="wstecz" className="h-4 w-4" /> Skrzynka zapytań</Link>
      <TytulPanelu tytul={`Zapytanie ${z.numer}`} opis={dataGodzina(z.utworzono)}
        akcje={<Odznaka rodzaj={odznaka(z.status)}>{ETYKIETY_STATUSU[z.status]}</Odznaka>} />

      <div className="grid gap-6 lg:grid-cols-[1fr_380px] [&>*]:min-w-0">
        <div className="space-y-6">
          {pom.wlaczony && !z.zanonimizowano && (przedSpotkaniem || kontakt) && <KartaPomostowa zapytanieId={z.id} instalatorId={instalatorId} numer={z.numer} przedSpotkaniem={przedSpotkaniem} />}
          <section className="karta p-5">
            <h2 className="mb-3 text-lg">Dane klienta</h2>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div><dt className="text-pomocniczy">Imię</dt><dd className="font-semibold">{kontakt ? z.imie : `widoczne ${poCzym}`}</dd></div>
              <div><dt className="text-pomocniczy">Telefon</dt><dd className="font-semibold">{kontakt ? z.telefon.replace(/(\d{3})(\d{3})(\d{3})/, "$1 $2 $3") : <>••• ••• ••• <span className="font-normal text-pomocniczy">(widoczny {poCzym})</span></>}</dd></div>
              <div><dt className="text-pomocniczy">E-mail</dt><dd className="font-semibold">{kontakt ? (z.email ?? "nie podano") : `widoczny ${poCzym}`}</dd></div>
              <div><dt className="text-pomocniczy">Lokalizacja</dt><dd className="font-semibold">{kontakt ? `${z.kodPocztowy}, ` : ""}{z.gminaId ? `gm. ${z.gminaId}, ` : ""}{z.powiat ? `pow. ${z.powiat}` : ""}{z.wojewodztwo ? `, woj. ${z.wojewodztwo}` : ""}{!kontakt && <span className="block font-normal text-pomocniczy">kod pocztowy {poCzym}</span>}</dd></div>
              <div><dt className="text-pomocniczy">Termin inwestycji</dt><dd className="font-semibold">{etykietaTerminu(z.termin)}</dd></div>
              <div><dt className="text-pomocniczy">Urządzenie</dt><dd className="font-semibold">{z.produktSlug ? czytelnie(z.produktSlug) : etykietaKategorii(z.kategoria)}{z.wersja ? ` (wersja: ${etykietaWersji(z.wersja)})` : ""}</dd></div>
            </dl>
          </section>
          <WartoscZapytania z={z} kontakt={kontakt} />
          <section className="karta p-5">
            <h2 className="mb-3 text-lg">Dane domu</h2>
            <dl className="grid gap-3 text-sm sm:grid-cols-3">
              <div><dt className="text-pomocniczy">Metraż</dt><dd className="font-semibold">{dom.metraz != null ? `${dom.metraz} m²` : "brak danych"}</dd></div>
              <div><dt className="text-pomocniczy">Rok budowy</dt><dd className="font-semibold">{etykietaRokuBudowy(dom.rokBudowy as string | null)}</dd></div>
              <div><dt className="text-pomocniczy">Ocieplenie</dt><dd className="font-semibold">{etykietaOcieplenia(dom.ocieplenie as string | null)}</dd></div>
              <div><dt className="text-pomocniczy">Obecne ogrzewanie</dt><dd className="font-semibold">{etykietaOgrzewania(dom.ogrzewanie as string | null)}</dd></div>
              <div><dt className="text-pomocniczy">Paliwo</dt><dd className="font-semibold">{etykietaPaliwa(dom.paliwo as string | null)}</dd></div>
              <div><dt className="text-pomocniczy">Osoby</dt><dd className="font-semibold">{czytelnie(dom.osoby)}</dd></div>
            </dl>
          </section>
          <section className="karta p-5">
            <h2 className="mb-1 text-lg">Zdjęcia i pliki od klienta{pliki ? ` (${pliki.length})` : ""}</h2>
            {!pliki ? <p className="text-sm text-pomocniczy">Zdjęcia i pliki od klienta zobaczysz po przyjęciu zapytania.</p> : (<>
            <p className="mb-3 text-xs text-pomocniczy">Nowe pliki pobierasz do sprawdzenia; podgląd w panelu pojawia się dopiero po oznaczeniu pliku jako sprawdzony (zielony). Odrzucone znikają z listy.</p>
            {pliki.length === 0 ? <p className="text-sm text-pomocniczy">Klient nie przesłał plików.</p> : (
              <ul className="grid gap-3 sm:grid-cols-2">
                {pliki.map((p) => (
                  <li key={p.id} className="rounded-xl border border-ramka p-3 text-sm">
                    {mozeWyswietlic(p) && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={`/api/pliki/${p.id}?podglad=1`} alt={`Zdjęcie od klienta: ${p.nazwa}`} className="mb-2 aspect-[4/3] w-full rounded-lg object-cover" loading="lazy" />
                    )}
                    <p className="truncate font-semibold" title={p.nazwa}>{p.nazwa}</p>
                    <p className="text-xs text-pomocniczy">{Math.ceil(p.rozmiar / 1024)} kB · {dataGodzina(p.utworzono)} · <Odznaka rodzaj={p.status === "ZIELONY" ? "ok" : "weryfikacja"}>{ETYKIETY_STATUSU_PLIKU[p.status]}</Odznaka></p>
                    <a className="link text-xs" href={`/api/pliki/${p.id}`}>Pobierz</a>
                    {p.status === "ZOLTY" && <OcenaPliku numer={z.numer} plikId={p.id} />}
                  </li>
                ))}
              </ul>
            )}
            </>)}
          </section>
          {kontakt && <ObslugaPoPrzyjeciu zapytanieId={z.id} />}
          <section className="karta p-5">
            <h2 className="mb-3 text-lg">Historia</h2>
            <ol className="space-y-2 text-sm">
              <li><span className="text-pomocniczy">{dataGodzina(z.utworzono)}</span> · utworzono zapytanie</li>
              {historia.map((h) => {
                const m = (h.zmiany ?? {}) as Record<string, string | null>;
                // Połączenia pomostowe: wpisy innych firm (wcześniejsze przydziały) i odsłuchy nadzoru nie są pokazywane.
                if ((h.akcja.startsWith("pomostowe.") || h.akcja === "portfel.oplata") && ((m.instalatorId && m.instalatorId !== instalatorId) || h.akcja === "pomostowe.odsluch")) return null;
                const opis = h.akcja === "zapytanie.status" ? `status: ${ETYKIETY_STATUSU[m.po as StatusZapytania] ?? m.po}`
                  : h.akcja === "zapytanie.status.api" ? `status przez API: ${m.po}`
                  : h.akcja === "zapytanie.zgloszenie" ? `zgłoszono jako niepoprawne (${m.powod})`
                  : h.akcja === "zapytanie.przekazanie" ? "przydzielono do Twojej firmy"
                  : h.akcja === "zapytanie.konfiguracja" ? `konfiguracja: ${ETYKIETY_KONFIGURACJI[m.po as keyof typeof ETYKIETY_KONFIGURACJI] ?? m.po}${m.uwagi ? ` – ${m.uwagi}` : ""} (${m.kto})`
                  : h.akcja === "centralka.polaczenie" ? "połączenie przez centralkę"
                  : h.akcja === "centralka.status" ? `centralka: ${m.po === "ZAKONCZONE" ? "rozmowa zakończona" : String(m.po).toLowerCase()}`
                  : h.akcja === "centralka.numer" ? "przypisano numer pośredniczący"
                  : h.akcja === "pomostowe.spotkanie" ? `spotkanie umówione na ${m.termin ? dataGodzina(m.termin) : "—"} (${m.kto})`
                  : h.akcja === "pomostowe.stracony" ? `kontakt stracony: ${m.powod} (${m.kto})`
                  : h.akcja === "pomostowe.sms" ? `SMS do klienta: zadzwoni firma ${m.firma}`
                  : h.akcja === "pomostowe.przychodzace" ? "klient oddzwonił na numer Piecomatu"
                  : h.akcja === "pomostowe.wizyta" ? `klient odpowiedział: wizyta ${String(m.wizytaPotwierdzona) === "true" ? "się odbyła" : "nie odbyła się"}`
                  : h.akcja === "pomostowe.odsluch" ? `odsłuch nagrania (${m.kto})`
                  : h.akcja === "pomostowe.sprzecznosc" ? "nadzór stwierdził sprzeczność (nagranie a oznaczenie kontaktu)"
                  : h.akcja === "portfel.oplata" ? "pobrano opłatę za lead"
                  : h.akcja === "zapytanie.plik" ? "klient przesłał plik"
                  : h.akcja === "instalacja.zapis" ? `zapisano montaż: ${m.urzadzenie} (${m.kto})`
                  : h.akcja.startsWith("wniosek.") ? `wniosek o dotację: ${({ "wniosek.utworzenie": "utworzono", "wniosek.zmiana": "zmiana", "wniosek.dokument": "dodano dokument", "wniosek.odhaczenie": "lista dokumentów" } as Record<string, string>)[h.akcja] ?? h.akcja} (${m.kto})`
                  : h.akcja === "serwis.potwierdzenie" ? "klient potwierdził przegląd"
                  : h.akcja === "serwis.status" ? `przegląd: ${m.po} (${m.kto})`
                  : h.akcja === "opinia.wystawienie" ? "klient wystawił opinię"
                  : h.akcja.startsWith("przeglady.przypomnienia.") ? (h.akcja.endsWith("wylaczone") ? "klient wyłączył przypomnienia" : "klient włączył przypomnienia")
                  : h.akcja === "finansowanie.wniosek" ? "klient wysłał zapytanie o finansowanie"
                  : h.akcja === "rodo.eksport" ? "eksport danych (RODO)" : h.akcja === "rodo.zadanie.klienta" ? "klient zgłosił żądanie usunięcia danych"
                  : h.akcja === "strefa.nowyLink" ? "wysłano nowy link do strefy klienta"
                  : h.akcja === "plik.ocena" ? `plik${pliki ? ` ${m.nazwa}` : ""}: ${m.po === "ZIELONY" ? "sprawdzony" : "odrzucony"} (${m.kto})` : h.akcja;
                return <li key={h.id}><span className="text-pomocniczy">{dataGodzina(h.kiedy)}</span> · {opis}</li>;
              })}
            </ol>
          </section>
        </div>

        <aside className="space-y-6">
          {z.status === "PRZYDZIELONE" && bezPrzyj && (
            <section className="karta p-5">
              <h2 className="mb-3 text-lg">Nie możesz obsłużyć?</h2>
              <p className="mb-3 text-sm text-pomocniczy">Odrzucenie przekazuje zapytanie kolejnej firmie. {oplata ? <>Opłata za lead ({oplata}) – {pom.trybRozliczeniaLeada === "za_rozmowe" ? "po pierwszej rozmowie z klientem" : "przy „Spotkanie umówione”"}.</> : "Rozliczenia wyłączone – bez opłaty."}</p>
              <PrzyjmijOdrzuc numer={z.numer} powody={POWODY_ODRZUCENIA} bezPrzyjecia />
            </section>
          )}
          {z.status === "PRZYDZIELONE" && !bezPrzyj && (
            <section className="karta p-5">
              <h2 className="mb-3 text-lg">Przyjęcie</h2>
              {z.terminPrzyjecia && <p className="mb-3 rounded-xl bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-800">Przyjmij do {dataGodzina(z.terminPrzyjecia)}. Potem zapytanie przejdzie do kolejnej firmy.</p>}
              <p className="mb-2 text-sm text-pomocniczy">Po przyjęciu zobaczysz imię, numer telefonu, e-mail i kod pocztowy klienta.</p>
              <p className="mb-4 text-sm">{oplata ? <>Przyjęcie bezpłatne. Opłata za umówione spotkanie: <strong>{oplata}</strong> · saldo portfela: <strong>{zlote(warunki!.saldoGrosze)} zł</strong></> : "Rozliczenia wyłączone – bez opłaty."}</p>
              {oplata && !warunki!.umowaZaakceptowana && <p className="mb-4 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">Zaakceptuj aktualną <Link className="link" href="/instalator/umowa">umowę z Piecomatem</Link>, aby przyjmować płatne zapytania.</p>}
              <PrzyjmijOdrzuc numer={z.numer} powody={POWODY_ODRZUCENIA} oplata={oplata} />
            </section>
          )}
          {kontakt && !z.zanonimizowano && !pom.wlaczony && <KontaktCentralka zapytanieId={z.id} instalatorId={instalatorId} numer={z.numer} zamkniete={z.status === "WYGRANA" || z.status === "PRZEGRANA"} />}
          {kontakt && (
            <section className="karta p-5">
              <h2 className="mb-2 text-lg">Weryfikacja konfiguracji</h2>
              <p className="mb-1 text-sm"><Odznaka rodzaj={mozeOplacic(z.konfiguracjaStatus) ? "ok" : "weryfikacja"}>{ETYKIETY_KONFIGURACJI[z.konfiguracjaStatus]}</Odznaka></p>
              {z.konfiguracjaUwagi && <p className="mb-2 text-sm text-pomocniczy">{z.konfiguracjaUwagi}</p>}
              <p className="mb-3 text-xs text-pomocniczy">Dopiero zatwierdzona konfiguracja może zostać opłacona przez klienta.</p>
              <WeryfikacjaKonfiguracji numer={z.numer} bom={pozycjeBom(z.bom)} zablokowana={!!z.zamowienieKlienta && !["OCZEKUJE_NA_PLATNOSC", "ANULOWANE"].includes(z.zamowienieKlienta.status)} />
            </section>
          )}
          {kontakt && z.zamowienieKlienta && (
            <section className="karta p-5">
              <h2 className="mb-2 text-lg">Zamówienie klienta</h2>
              <p className="text-sm">{z.zamowienieKlienta.numer}: <Odznaka rodzaj={["ZWROT", "REKLAMACJA", "ODSTAPIENIE", "ANULOWANE"].includes(z.zamowienieKlienta.status) ? "blad" : "ok"}>{ETYKIETY_ZAMOWIENIA_KLIENTA[z.zamowienieKlienta.status]}</Odznaka></p>
              <ul className="mt-2 space-y-1 text-xs text-pomocniczy">
                {((z.zamowienieKlienta.historia ?? []) as unknown as WpisHistorii[]).map((h, i) => <li key={i}>{dataGodzina(h.kiedy)} · {ETYKIETY_ZAMOWIENIA_KLIENTA[h.status] ?? h.status}</li>)}
              </ul>
              <p className="mt-2 text-xs text-pomocniczy">Towar wysyła hurtownia na adres klienta. Statusy aktualizuje Piecomat.</p>
            </section>
          )}
          {kontakt && (
            <section className="karta p-5">
              <h2 className="mb-3 text-lg">Status</h2>
              <ZmianaStatusu numer={z.numer} statusy={statusyPracy} />
            </section>
          )}
          {(z.zgloszenie || zglos.ok) && (
            <section className="karta p-5">
              <h2 className="mb-3 text-lg">Zapytanie niepoprawne?</h2>
              {z.zgloszenie ? (
                <div className="space-y-2 text-sm">
                  <p>Zgłoszono {dataGodzina(z.zgloszenie.utworzono)}: <strong>{z.zgloszenie.powod}</strong></p>
                  <Odznaka rodzaj={STATUS_ZGLOSZENIA[z.zgloszenie.status][1]}>{STATUS_ZGLOSZENIA[z.zgloszenie.status][0]}</Odznaka>
                  {z.zgloszenie.uzasadnienie && <p className="text-pomocniczy">Uzasadnienie nadzoru: {z.zgloszenie.uzasadnienie}</p>}
                </div>
              ) : (
                <>
                  <p className="mb-3 text-sm text-pomocniczy">Np. fałszywy numer. Nadzór rozpatrzy zgłoszenie; uznane zgłoszenie jest podstawą zwrotu opłaty za spotkanie.</p>
                  <ZglosNiepoprawne numer={z.numer} powody={POWODY_NIEPOPRAWNEGO} />
                </>
              )}
            </section>
          )}
        </aside>
      </div>
    </>
  );
}

/**
 * Wartość zapytania (AUD-025/034): rodzaj, moc, zestaw (BOM), wycena, szacunek dotacji – migawka z chwili wysłania.
 * Widoczna przed przyjęciem (decyzja „przyjmuję / odrzucam”); opis klienta i kwota jego oferty – dopiero po przyjęciu.
 */
function WartoscZapytania({ z, kontakt }: { z: { typZapytania: TypZapytania; mocKw: number | null; wynikDoboru: unknown; bom: unknown; wycena: unknown; dotacja: unknown; wiadomosc: string | null; kwotaOfertyBrutto: number | null }; kontakt: boolean }) {
  const bom = (Array.isArray(z.bom) ? z.bom : []) as { nazwa?: string; ilosc?: number; jednostka?: string; cena?: number | null; demo?: boolean }[];
  const w = (z.wycena ?? null) as WycenaLeada | null;
  const d = (z.dotacja ?? null) as DotacjaLeada | null;
  return (
    <section className="karta p-5">
      <h2 className="mb-3 text-lg">Wartość zapytania</h2>
      <dl className="grid gap-3 text-sm sm:grid-cols-3">
        <div><dt className="text-pomocniczy">Rodzaj</dt><dd className="font-semibold">{ETYKIETY_TYPU[z.typZapytania]}</dd></div>
        <div><dt className="text-pomocniczy">Moc z doboru</dt><dd className="font-semibold">{mocTekst(z)}</dd></div>
        <div><dt className="text-pomocniczy">Wycena zestawu z montażem</dt><dd className="font-semibold">{kwota(w?.sumaBrutto ?? null)}{w?.cennik ? <span className="block font-normal text-pomocniczy">{w.cennik}</span> : null}</dd></div>
        <div className="sm:col-span-3"><dt className="text-pomocniczy">Szacunek dotacji</dt><dd className="font-semibold">{d ? (d.kwota != null ? `do ${kwota(d.kwota)} (${d.program})` : d.powod) : "do weryfikacji"}{d?.demo ? " · demo" : ""}</dd></div>
      </dl>
      {bom.length > 0 ? (
        <ul className="mt-4 divide-y divide-ramka rounded-xl border border-ramka text-sm">
          {bom.map((b, i) => <li key={i} className="flex justify-between gap-3 px-3 py-2"><span>{b.nazwa ?? "pozycja"}{b.demo && !/demo/i.test(b.nazwa ?? "") ? " (demo)" : ""}</span><span className="whitespace-nowrap text-pomocniczy">{b.ilosc ?? 1} {b.jednostka ?? "szt."}{b.cena != null ? ` · ${kwota(b.cena * (b.ilosc ?? 1))}` : ""}</span></li>)}
        </ul>
      ) : <p className="mt-4 text-sm text-pomocniczy">Zestaw: do weryfikacji – klient nie ma jeszcze konfiguracji.</p>}
      {w?.doWeryfikacji && w.doWeryfikacji.length > 0 && <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-pomocniczy">{w.doWeryfikacji.map((t) => <li key={t}>{t}</li>)}</ul>}
      {w?.kominDoSprawdzenia && w.kominDoSprawdzenia.length > 0 && <p className="mt-2 text-xs text-pomocniczy">Komin do sprawdzenia: {w.kominDoSprawdzenia.join("; ")}</p>}
      {z.typZapytania === "SPRAWDZENIE_OFERTY" && (
        <p className="mt-3 text-sm">Kwota oferty klienta: <strong>{kontakt ? kwota(z.kwotaOfertyBrutto, "nie podano") : z.kwotaOfertyBrutto != null ? "podana – widoczna po przyjęciu" : "nie podano"}</strong></p>
      )}
      {z.wiadomosc && <p className="mt-3 text-sm">{kontakt ? <>Wiadomość od klienta: <span className="whitespace-pre-line">{z.wiadomosc}</span></> : <span className="text-pomocniczy">Klient dołączył wiadomość – widoczna po przyjęciu.</span>}</p>}
    </section>
  );
}
