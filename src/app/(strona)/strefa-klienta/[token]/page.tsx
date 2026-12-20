import type { Metadata } from "next";
import { etykietaKategorii, etykietaWersji } from "@/lib/etykiety";
import { aktualneTresci } from "@/lib/zgody/serwer";
import Link from "next/link";
import { Kontener, NaglowekStrony, Uwaga } from "@/components/ui/Sekcja";
import { DoWeryfikacji, Odznaka } from "@/components/ui/Odznaka";
import { bazaDostepna } from "@/lib/db";
import { data, dataGodzina } from "@/lib/format";
import { marka } from "@/config/marka";
import { daneStrefy, zapytanieStrefy } from "@/lib/strefa/serwer";
import { ETAPY_KLIENTA, etapKlienta } from "@/lib/strefa/os";
import { tokenZdjec } from "@/lib/pliki/token";
import { ETYKIETY_STATUSU_PLIKU } from "@/lib/pliki/dostep";
import { ETYKIETY_KONFIGURACJI, mozeOplacic } from "@/lib/zapytania/przejscia";
import { ETYKIETY_ZAMOWIENIA_KLIENTA } from "@/lib/sprzedaz/reguly";
import { ETYKIETY_SERWISU } from "@/lib/przeglady/reguly";
import { ETYKIETY_OPINII } from "@/lib/opinie/reguly";
import { ZASTRZEZENIE_WNIOSKU, braki, indeksEtapu, nazwaEtapu } from "@/lib/wnioski/reguly";
import { zlote } from "@/lib/portfel/ustawienia";
import { rataZPrzykladu } from "@/lib/finansowanie/reguly";
import { StrefaDemo } from "./StrefaDemo";
import { trybDemo } from "@/lib/demo/tryb";
import { DodajDokument, Finansowanie, NowyLink, Odhacz, Opinia, PotwierdzPrzeglad, Przypomnienia, RozpocznijWniosek, UsunDane } from "./Formularze";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Strefa klienta", robots: { index: false, follow: false }, referrer: "no-referrer" };

function Os({ etapy, aktualny }: { etapy: readonly string[]; aktualny: number }) {
  return (
    <ol className="mt-4 flex flex-col gap-3 md:flex-row md:gap-2">
      {etapy.map((e, i) => (
        <li key={e} className="flex items-center gap-3 md:flex-1 md:flex-col md:items-start md:gap-2" aria-current={i === aktualny ? "step" : undefined}>
          <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-naglowek text-xs font-extrabold ${i < aktualny ? "bg-dotacja text-white" : i === aktualny ? "bg-granat text-biel" : "border border-popiol bg-white text-pomocniczy"}`}>{i + 1}</span>
          <span className={`text-sm ${i === aktualny ? "font-semibold" : "text-pomocniczy"}`}>{e}</span>
        </li>
      ))}
    </ol>
  );
}

const czytelnie = (v: string | null) => (v ? v.replaceAll("-", " ").replaceAll("_", " ") : "do ustalenia");

export default async function StrefaKlienta({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  // Strefa pokazowa tylko w trybie demo (AUD-031); na produkcji „demo” to po prostu nieważny link.
  if (token === "demo" && trybDemo()) return <StrefaDemo />;
  const id = bazaDostepna() ? await zapytanieStrefy(token) : null;
  const d = id ? await daneStrefy(id) : null;
  const tresciZgod = await aktualneTresci(["przekazanie_partnerowi_finansowemu", "przypomnienia_przeglady"]);
  const zgodaFin = tresciZgod.przekazanie_partnerowi_finansowemu?.tresc ?? "";
  const zgodaPrzeglady = tresciZgod.przypomnienia_przeglady;
  if (!d) {
    return (
      <>
        <NaglowekStrony nadtytul="Strefa klienta" tytul="Link jest nieważny lub wygasł" />
        <Kontener className="max-w-xl pb-10">
          <section className="karta p-5 md:p-6">
            <p className="text-sm">Podaj numer zapytania i adres e-mail z zapytania – wyślemy nowy link do strefy klienta.</p>
            <NowyLink />
          </section>
        </Kontener>
      </>
    );
  }
  const { z, moduly, przeglad, listaKlienta, dokumentyWniosku, instalator, zdjecia, ocena } = d;
  const etap = etapKlienta(z.status);
  const linkZdjec = `/zdjecia?t=${await tokenZdjec(z.id)}`;
  const wn = z.wniosekDotacji;
  const fin = moduly.finansowanie;
  const przyk = fin.przyklad;
  const brakiWniosku = braki(listaKlienta);

  return (
    <>
      <NaglowekStrony nadtytul="Strefa klienta" tytul={`Zapytanie ${z.numer}`} opis={<>Podgląd bez hasła, przez link z e-maila. Nie przekazuj tego linku innym osobom.</>} />
      <Kontener className="grid gap-6 pb-10 lg:grid-cols-[1fr_380px] [&>*]:min-w-0">
        <div className="space-y-5">
          <section className="karta p-5 md:p-6">
            <h2 className="text-lg">Status zapytania</h2>
            <p className="mt-1 text-sm text-pomocniczy">Teraz: <strong className="text-granat">{etap.opis}</strong> · złożone {dataGodzina(z.utworzono)}</p>
            {!etap.zamkniete && <Os etapy={ETAPY_KLIENTA} aktualny={etap.indeks} />}
          </section>

          <section className="karta p-5 md:p-6">
            <h2 className="text-lg">Zdjęcia i weryfikacja konfiguracji</h2>
            <p className="mt-2 text-sm">Konfiguracja: <strong>{ETYKIETY_KONFIGURACJI[z.konfiguracjaStatus]}</strong>{z.konfiguracjaUwagi ? ` – ${z.konfiguracjaUwagi}` : ""}</p>
            {zdjecia.length === 0 ? <p className="mt-2 text-sm text-pomocniczy">Nie przesłano jeszcze zdjęć.</p> : (
              <ul className="mt-3 space-y-1 text-sm">
                {zdjecia.map((p) => <li key={p.id} className="flex flex-wrap items-center gap-2"><span className="truncate">{p.nazwa}</span><Odznaka rodzaj={p.status === "ZIELONY" ? "ok" : p.status === "CZERWONY" ? "blad" : "weryfikacja"}>{ETYKIETY_STATUSU_PLIKU[p.status]}</Odznaka>{p.status === "CZERWONY" && p.notatka && <span className="text-xs text-pomocniczy">{p.notatka}</span>}</li>)}
              </ul>
            )}
            <Link href={linkZdjec} className="przycisk-drugi mt-4">Dosyłam zdjęcia</Link>
          </section>

          <section className="karta p-5 md:p-6" id="zakup">
            <h2 className="text-lg">Zakup zestawu</h2>
            {z.zamowienieKlienta && z.zamowienieKlienta.status !== "ANULOWANE" ? (
              <p className="mt-2 text-sm">Zamówienie {z.zamowienieKlienta.numer}: <strong>{ETYKIETY_ZAMOWIENIA_KLIENTA[z.zamowienieKlienta.status]}</strong></p>
            ) : (
              <p className="mt-2 text-sm text-pomocniczy">{mozeOplacic(z.konfiguracjaStatus) ? "Konfiguracja zatwierdzona – możesz zamówić zestaw z dostawą do domu." : "Zakup będzie możliwy po zatwierdzeniu konfiguracji przez instalatora."}</p>
            )}
            <Link href={`/strefa-klienta/${token}/platnosc`} className="przycisk-drugi mt-4">{z.zamowienieKlienta && z.zamowienieKlienta.status !== "ANULOWANE" ? "Szczegóły zamówienia" : "Zamówienie i płatność"}</Link>
          </section>

          {moduly.wnioski.wlaczony && (
            <section className="karta border-dotacja/30 p-5 md:p-6" id="wniosek">
              <h2 className="text-lg text-dotacja">Wniosek o dotację</h2>
              {!wn ? (
                <>
                  <p className="mt-2 text-sm">Pomożemy zebrać dokumenty i pilnować terminów. Lista dokumentów zależy od Twojej sytuacji – ustali ją instalator.</p>
                  <RozpocznijWniosek token={token} />
                </>
              ) : (
                <>
                  <Os etapy={moduly.wnioski.etapy.map((e) => e.nazwa)} aktualny={Math.max(0, indeksEtapu(moduly.wnioski, wn.etap))} />
                  <p className="mt-3 text-sm">Etap: <strong>{nazwaEtapu(moduly.wnioski, wn.etap)}</strong>{wn.terminUzupelnienia && <> · termin: <strong>{data(wn.terminUzupelnienia)}</strong></>}</p>
                  {wn.uwagi && <p className="mt-1 text-sm text-pomocniczy">{wn.uwagi}</p>}
                  <h3 className="mt-5 text-base">Dokumenty</h3>
                  {!listaKlienta ? (
                    <p className="mt-1 text-sm text-pomocniczy">Lista wymaganych dokumentów: <DoWeryfikacji /> – {wn.scenariusz ? "lista dla tego scenariusza nie została jeszcze uzupełniona z dokumentów programu." : "instalator wybierze scenariusz wniosku."}</p>
                  ) : listaKlienta.length === 0 ? (
                    <p className="mt-1 text-sm text-pomocniczy">Lista dokumentów dla tego scenariusza jest pusta <DoWeryfikacji />.</p>
                  ) : (
                    <>
                      <p className="mt-1 text-sm text-pomocniczy">{brakiWniosku.length ? `Brakuje: ${brakiWniosku.length} z ${listaKlienta.length}.` : "Wszystkie pozycje gotowe."}</p>
                      <ul className="mt-3 divide-y divide-ramka text-sm">
                        {listaKlienta.map((p) => (
                          <li key={p.klucz} className="py-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span aria-hidden>{p.gotowe ? "✓" : "○"}</span>
                              <strong>{p.nazwa}</strong>
                              <Odznaka rodzaj="neutralna">{p.dla === "klient" ? "Ty" : p.dla === "instalator" ? "instalator" : "Ty lub instalator"}</Odznaka>
                              {p.pliki > 0 && <span className="text-xs text-pomocniczy">plików: {p.pliki}</span>}
                              {p.dla !== "instalator" && <Odhacz token={token} klucz={p.klucz} gotowe={!!p.odhaczyl} />}
                            </div>
                            {p.opis && <p className="mt-1 pl-6 text-xs text-pomocniczy">{p.opis}</p>}
                          </li>
                        ))}
                      </ul>
                      {dokumentyWniosku.length > 0 && (
                        <p className="mt-2 text-xs text-pomocniczy">Przesłane: {dokumentyWniosku.map((x) => `${x.plik.nazwa} (${ETYKIETY_STATUSU_PLIKU[x.plik.status]})`).join(", ")}</p>
                      )}
                      <DodajDokument token={token} pozycje={listaKlienta.filter((p) => p.dla !== "instalator")} />
                    </>
                  )}
                </>
              )}
              <p className="mt-4 text-xs text-pomocniczy">{ZASTRZEZENIE_WNIOSKU} {marka.zastrzezenie}</p>
            </section>
          )}

          <section className="karta p-5 md:p-6" id="przeglady">
            <h2 className="text-lg">Urządzenie i przeglądy</h2>
            {!z.instalacja || !przeglad ? (
              <p className="mt-2 text-sm text-pomocniczy">Pojawią się po zakończeniu montażu. Przypomnienie przyjdzie przed terminem, a zapytanie serwisowe powstanie dopiero po Twoim potwierdzeniu.</p>
            ) : (
              <>
                <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-3">
                  <div><dt className="text-pomocniczy">Urządzenie</dt><dd className="font-semibold">{z.instalacja.urzadzenie}</dd></div>
                  <div><dt className="text-pomocniczy">Data montażu</dt><dd className="font-semibold">{data(z.instalacja.dataMontazu)}</dd></div>
                  <div><dt className="text-pomocniczy">Kolejny przegląd</dt><dd className="font-semibold">{przeglad.termin ? data(przeglad.termin) : <DoWeryfikacji />}</dd></div>
                </dl>
                {przeglad.interwal && <p className="mt-2 text-xs text-pomocniczy">Interwał: co {przeglad.interwal.miesiace} mies. ({przeglad.interwal.zrodlo === "dtr" ? "wg dokumentacji producenta" : "wg ustawień serwisu – producent nie podaje interwału"}).</p>}
                {moduly.przeglady.wlaczony && przeglad.termin && (
                  przeglad.serwis
                    ? <p className="mt-3 text-sm">Zgłoszony przegląd: <strong>{ETYKIETY_SERWISU[przeglad.serwis.status]}</strong>{przeglad.serwis.umowiono ? `, wizyta ${data(przeglad.serwis.umowiono)}` : ""}</p>
                    : <PotwierdzPrzeglad token={token} />
                )}
              </>
            )}
          </section>

          {(z.opinia || d.mozeOpinie) && (
            <section className="karta p-5 md:p-6" id="opinia">
              <h2 className="text-lg">Opinia o instalatorze</h2>
              {z.opinia ? (
                <div className="mt-2 text-sm">
                  <p><span className="text-plomien" aria-label={`${z.opinia.ocena} z 5`}>{"★".repeat(z.opinia.ocena)}</span><span className="text-popiol" aria-hidden>{"★".repeat(5 - z.opinia.ocena)}</span> · {ETYKIETY_OPINII[z.opinia.status]}</p>
                  {z.opinia.komentarz && <p className="mt-1">{z.opinia.komentarz}</p>}
                  {z.opinia.odpowiedz && <p className="mt-2 border-l-2 border-ramka pl-3 text-pomocniczy">Odpowiedź instalatora: {z.opinia.odpowiedz}</p>}
                </div>
              ) : (
                <>
                  <p className="mt-1 text-sm text-pomocniczy">Opinie mogą wystawiać tylko klienci ze zrealizowanym zleceniem. Każdą opinię sprawdzamy przed publikacją.</p>
                  {moduly.opinie.zasady && <details className="mt-2 text-xs text-pomocniczy"><summary className="cursor-pointer">Zasady publikacji opinii</summary><p className="mt-1 whitespace-pre-line">{moduly.opinie.zasady}</p></details>}
                  <Opinia token={token} />
                </>
              )}
            </section>
          )}

          {d.finansowanie && (
            <section className="karta p-5 md:p-6" id="finansowanie">
              <h2 className="text-lg">Finansowanie części niepokrytej dotacją</h2>
              <Finansowanie token={token} p={{ partner: fin.partner, okresyMies: fin.okresyMies, kwotaMinGrosze: fin.kwotaMinGrosze, kwotaMaxGrosze: fin.kwotaMaxGrosze, rataPrzykladu: rataZPrzykladu(przyk), kwotaPrzykladu: zlote(przyk.kwotaKredytuGrosze), okresPrzykladu: przyk.okresMies, trescZgody: zgodaFin, wersjaZgody: tresciZgod.przekazanie_partnerowi_finansowemu?.wersja ?? 1 }} />
              <p className="mt-4 rounded-xl border border-ramka p-3 text-xs text-pomocniczy">
                <strong>Przykład reprezentatywny</strong> (dane partnera {fin.partner}, stan na {przyk.dataWyliczenia}): RRSO {przyk.rrsoProc}%, całkowita kwota kredytu {zlote(przyk.kwotaKredytuGrosze)},
                {" "}oprocentowanie {przyk.oprocentowanieProc}%, prowizja {zlote(przyk.prowizjaGrosze)}, całkowity koszt kredytu {zlote(przyk.calkowityKosztGrosze)},
                {" "}całkowita kwota do zapłaty {zlote(przyk.calkowitaKwotaDoZaplatyGrosze)}, okres {przyk.okresMies} mies., {przyk.liczbaRat} rat po {rataZPrzykladu(przyk)}.
                {" "}Pośredniczymy w przekazaniu zapytania; decyzję kredytową podejmuje partner.
              </p>
              {z.wnioskiFinansowania.length > 0 && <p className="mt-2 text-xs text-pomocniczy">Wysłane: {z.wnioskiFinansowania.map((w) => `${dataGodzina(w.utworzono)} – ${zlote(w.kwotaGrosze)}, ${w.okresMies} mies. (${w.status === "PRZEKAZANY" ? "przekazany" : "błąd"})`).join("; ")}</p>}
            </section>
          )}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <section className="karta p-5">
            <p className="text-xs font-semibold tracking-wide text-pomocniczy uppercase">Twój zestaw</p>
            <p className="mt-2 font-semibold">{z.produktSlug ? czytelnie(z.produktSlug) : "Zestaw w trakcie ustalania"}</p>
            <p className="text-sm text-pomocniczy">{etykietaKategorii(z.kategoria)}{z.wersja ? ` · wersja: ${etykietaWersji(z.wersja)}` : ""}</p>
            <p className="mt-2 text-xs text-pomocniczy">Kwoty są szacunkiem. Wiążąca cena po weryfikacji instalatora.</p>
          </section>
          <section className="karta p-5">
            <p className="text-xs font-semibold tracking-wide text-pomocniczy uppercase">Instalator</p>
            {instalator ? (
              <>
                <p className="mt-2 font-semibold">{instalator.nazwa}</p>
                {instalator.telefon && <p className="text-sm">tel. {instalator.telefon}</p>}
                {instalator.email && <p className="text-sm">{instalator.email}</p>}
                {ocena && <p className="mt-1 text-sm">Ocena klientów: <strong>{ocena.srednia.toLocaleString("pl-PL")}/5</strong> ({ocena.liczba})</p>}
              </>
            ) : <p className="mt-2 text-sm text-pomocniczy">Pokażemy go, gdy przyjmie Twoje zapytanie.</p>}
          </section>
          <section className="karta p-5">
            <h2 className="text-base">Twoje dane i zgody</h2>
            <div className="mt-3 flex flex-col gap-2">
              <Przypomnienia token={token} wlaczone={d.zgodaPrzeglady && !z.instalacja?.przypomnieniaWylaczone} trescZgody={zgodaPrzeglady?.tresc ?? ""} wersjaZgody={zgodaPrzeglady?.wersja ?? 1} />
              <form method="post" action="/api/strefa/eksport">
                <input type="hidden" name="t" value={token} />
                <button className="przycisk-drugi w-full">Pobierz moje dane</button>
              </form>
              <UsunDane token={token} />
            </div>
          </section>
          <Uwaga>Strefa działa bez hasła. Link jest ważny ograniczony czas – po wygaśnięciu poprosisz o nowy na e-mail z zapytania.</Uwaga>
        </aside>
      </Kontener>
    </>
  );
}
