import type { Metadata } from "next";
import Link from "next/link";
import { Kontener, NaglowekStrony, Uwaga } from "@/components/ui/Sekcja";
import { Demo, Odznaka } from "@/components/ui/Odznaka";
import { bazaDostepna, db } from "@/lib/db";
import { data, dataGodzina } from "@/lib/format";
import { zlote } from "@/lib/portfel/ustawienia";
import { zapytanieStrefy } from "@/lib/strefa/serwer";
import { ETYKIETY_KONFIGURACJI, mozeOplacic } from "@/lib/zapytania/przejscia";
import { ETYKIETY_ZAMOWIENIA_KLIENTA, OS_ZAMOWIENIA, zlNaGrosze } from "@/lib/sprzedaz/reguly";
import { stanSprzedazy } from "@/lib/sprzedaz/serwer";
import { BramkaTestowa, FormularzPlatnosci, Odstapienie } from "./Formularze";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Płatność za zestaw", robots: { index: false, follow: false }, referrer: "no-referrer" };

const ETYKIETY_PLATNOSCI = { OCZEKUJE: "oczekuje", OPLACONA: "opłacona", ANULOWANA: "anulowana" } as const;
const RODZAJ = { ZALICZKA: "zaliczka", CALOSC: "całość", DOPLATA: "dopłata" } as const;
const ilosc = (v: { toNumber(): number } | number) => (typeof v === "number" ? v : v.toNumber()).toLocaleString("pl-PL");

/** Ekran 10 (sekcja 18): płatność za zatwierdzony zestaw. Operator płatności – atrapa w trybie testowym. */
export default async function PlatnoscZaZestaw({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ p?: string; oplacono?: string }> }) {
  const { token } = await params;
  const sp = await searchParams;
  const id = bazaDostepna() ? await zapytanieStrefy(token) : null;
  const st = id ? await stanSprzedazy(id) : null;
  if (!st) {
    return (
      <>
        <NaglowekStrony nadtytul="Strefa klienta" tytul="Link jest nieważny lub wygasł" />
        <Kontener className="max-w-xl pb-10"><p className="text-sm"><Link className="link" href={`/strefa-klienta/${token}`}>Wróć do strefy klienta</Link>, aby poprosić o nowy link.</p></Kontener>
      </>
    );
  }
  const { z, zam, saldo, wycena, doPrzygotowania, kwotaBrutto, blad, opcje, regulamin, operator, termin, odstapienie } = st;
  const bramka = sp.p ? await db().platnoscKlienta.findFirst({ where: { id: sp.p, zamowienie: { zapytanieId: z.id } } }) : null;
  const pozycje = doPrzygotowania ? wycena!.pozycje.map((p) => ({ nazwa: p.nazwa, ilosc: p.ilosc, jednostka: p.jednostka, cena: p.cenaBrutto, demo: p.demo }))
    : zam!.pozycje.map((p) => ({ nazwa: p.nazwa, ilosc: p.ilosc, jednostka: p.jednostka, cena: p.cenaBrutto.toString(), demo: p.zrodloCeny.startsWith("demo") }));
  const demo = (zam?.demo ?? false) || pozycje.some((p) => p.demo) || z.demo;
  const indeksOsi = zam ? OS_ZAMOWIENIA.indexOf(zam.status === "ZALICZKA_OPLACONA" ? "OCZEKUJE_NA_PLATNOSC" : zam.status) : 0;

  return (
    <>
      <NaglowekStrony nadtytul="Strefa klienta" tytul={zam && !doPrzygotowania ? `Zamówienie ${zam.numer}` : "Płatność za zatwierdzony zestaw"}
        opis={<>Zapytanie {z.numer}. <Link className="link" href={`/strefa-klienta/${token}`}>Wróć do strefy klienta</Link></>} />
      <Kontener className="grid gap-6 pb-10 lg:grid-cols-[1fr_380px] [&>*]:min-w-0">
        <div className="space-y-5">
          {operator?.testowy && <p className="rounded-xl border-2 border-dashed border-amber-300 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900">Tryb testowy: operator płatności to atrapa – żadne pieniądze nie są pobierane.</p>}
          {sp.oplacono && <p role="status" className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Dziękujemy – płatność przyjęta.</p>}

          {bramka && bramka.status === "OCZEKUJE" && (
            <section className="karta space-y-4 border-2 border-dashed border-amber-300 p-6">
              <p className="text-sm font-semibold tracking-wide text-amber-800 uppercase">Bramka płatności · atrapa (test)</p>
              <p>{RODZAJ[bramka.rodzaj]}: <strong className="text-2xl">{zlote(bramka.kwotaGrosze)}</strong></p>
              <BramkaTestowa token={token} platnoscId={bramka.id} />
            </section>
          )}

          <section className="karta p-5 md:p-6">
            <h2 className="text-lg">Weryfikacja konfiguracji</h2>
            <p className="mt-2 text-sm">
              <Odznaka rodzaj={mozeOplacic(z.konfiguracjaStatus) ? "ok" : "weryfikacja"}>{ETYKIETY_KONFIGURACJI[z.konfiguracjaStatus]}</Odznaka>
              {z.konfiguracjaUwagi && <span className="ml-2 text-pomocniczy">{z.konfiguracjaUwagi}</span>}
            </p>
            {!mozeOplacic(z.konfiguracjaStatus) && <p className="mt-2 text-sm text-pomocniczy">Płatność będzie możliwa, gdy instalator zatwierdzi konfigurację (po zdjęciach albo oględzinach).</p>}
          </section>

          {zam && !doPrzygotowania && (
            <section className="karta p-5 md:p-6">
              <h2 className="text-lg">Status zamówienia</h2>
              <p className="mt-1 text-sm">Teraz: <strong>{ETYKIETY_ZAMOWIENIA_KLIENTA[zam.status]}</strong></p>
              {indeksOsi >= 0 && (
                <ol className="mt-3 flex flex-col gap-2 text-sm md:flex-row">
                  {OS_ZAMOWIENIA.map((s, i) => <li key={s} className={`md:flex-1 ${i <= indeksOsi ? "font-semibold" : "text-pomocniczy"}`}>{i + 1}. {ETYKIETY_ZAMOWIENIA_KLIENTA[s]}</li>)}
                </ol>
              )}
              <ul className="mt-3 space-y-1 text-xs text-pomocniczy">
                {(zam.historia as { status: keyof typeof ETYKIETY_ZAMOWIENIA_KLIENTA; kiedy: string }[]).map((h, i) => <li key={i}>{dataGodzina(h.kiedy)} · {ETYKIETY_ZAMOWIENIA_KLIENTA[h.status] ?? h.status}</li>)}
              </ul>
              {zam.odbiorca && <p className="mt-3 text-sm">Dostawa: {zam.odbiorca}, {zam.ulica}, {zam.kodPocztowy} {zam.miejscowosc}</p>}
            </section>
          )}

          <section className="karta p-5 md:p-6">
            <h2 className="text-lg">Zestaw do zakupu {demo && <Demo />}</h2>
            <p className="mt-1 text-xs text-pomocniczy">Towar z hurtowni z dostawą do Ciebie. Montaż rozliczasz z instalatorem.</p>
            <ul className="mt-3 divide-y divide-ramka text-sm">
              {pozycje.map((p, i) => (
                <li key={i} className="flex justify-between gap-3 py-2">
                  <span>{p.nazwa} <span className="text-pomocniczy">× {ilosc(p.ilosc)} {p.jednostka}</span></span>
                  <span className="shrink-0 font-semibold">{p.cena == null ? "do weryfikacji" : `${zlote(zlNaGrosze(p.cena))} / ${p.jednostka}`}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 flex justify-between border-t border-ramka pt-3"><span className="font-semibold">Razem brutto</span><strong className="text-xl">{kwotaBrutto == null ? "wycena po kontakcie" : zlote(kwotaBrutto)}</strong></p>
            {zam && saldo !== 0 && <p className="mt-1 text-sm text-pomocniczy">Wpłacono: {zlote(saldo)}</p>}
          </section>

          {zam && !doPrzygotowania && zam.konsument && ["ZALICZKA_OPLACONA", "OPLACONE", "ZAMOWIONE", "WYSLANE", "DOSTARCZONE", "ODSTAPIENIE"].includes(zam.status) && (
            <section className="karta p-5 md:p-6" id="odstapienie">
              <h2 className="text-lg">Odstąpienie od umowy (14 dni)</h2>
              {zam.status === "ODSTAPIENIE" ? (
                <p className="mt-2 text-sm">Oświadczenie złożone {zam.odstapiono ? dataGodzina(zam.odstapiono) : ""}. Zwrot płatności – do 14 dni od otrzymania oświadczenia.</p>
              ) : (
                <>
                  <p className="mt-2 text-sm">{termin ? <>Możesz odstąpić od umowy bez podawania przyczyny do <strong>{data(termin)}</strong> (koniec dnia, czas polski).</> : "Możesz odstąpić od umowy bez podawania przyczyny – także przed dostawą. Termin 14 dni liczy się od dnia dostarczenia towaru."}</p>
                  {odstapienie?.ok ? <Odstapienie token={token} /> : <p className="mt-2 text-sm text-pomocniczy">{odstapienie && !odstapienie.ok ? odstapienie.blad : ""}</p>}
                </>
              )}
            </section>
          )}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <section className="karta p-5">
            <h2 className="text-base">Zapłać</h2>
            {blad ? <p className="mt-2 text-sm text-pomocniczy">{blad}</p>
              : opcje.length === 0 ? <p className="mt-2 text-sm text-pomocniczy">{zam && saldo >= (zam.kwotaBruttoGrosze ?? 0) ? "Zamówienie jest opłacone." : "Płatność nie jest teraz dostępna."}</p>
              : (
                <div className="mt-3">
                  <FormularzPlatnosci token={token} opcje={opcje} nowe={doPrzygotowania}
                    domyslne={{ odbiorca: zam?.odbiorca ?? z.imie, kodPocztowy: zam?.kodPocztowy ?? z.kodPocztowy, telefon: zam?.telefon ?? z.telefon }}
                    wersjaRegulaminu={regulamin.wersja} szkicRegulaminu={regulamin.szkic} />
                </div>
              )}
            {!doPrzygotowania && zam && zam.platnosci.length > 0 && (
              <ul className="mt-4 space-y-1 border-t border-ramka pt-3 text-xs text-pomocniczy">
                {zam.platnosci.map((p) => <li key={p.id}>{dataGodzina(p.utworzono)} · {RODZAJ[p.rodzaj]} {zlote(p.kwotaGrosze)} · {ETYKIETY_PLATNOSCI[p.status]}{p.testowa ? " (test)" : ""}</li>)}
              </ul>
            )}
          </section>
          <Uwaga>Zamówienie dotyczy zestawu zatwierdzonego przez instalatora. Regulamin sprzedaży jest szkicem do uzupełnienia przez prawnika.</Uwaga>
        </aside>
      </Kontener>
    </>
  );
}
