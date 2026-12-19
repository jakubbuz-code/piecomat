import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import { bazaDostepna, db } from "@/lib/db";
import { data, dataGodzina } from "@/lib/format";
import { zlote } from "@/lib/portfel/ustawienia";
import { dzienWarszawa } from "@/lib/strefaCzasowa";
import { kwotaDokladna } from "@/lib/hurtownie/ceny";
import { ETYKIETY_STATUSU_ZAMOWIENIA } from "@/lib/hurtownie/zamowienia";
import { Tabela, TytulPanelu } from "@/components/panel/Powloka";
import { Sekcja } from "@/components/panel/nadzor/Wspolne";
import { Demo } from "@/components/ui/Odznaka";
import { FormularzAkcji } from "@/components/panel/ceny/FormularzAkcji";
import { ETYKIETY_ZAMOWIENIA_KLIENTA, PRZEJSCIA_RECZNE, terminOdstapienia, type WpisHistorii } from "@/lib/sprzedaz/reguly";
import { kwotaRaportu } from "@/lib/sprzedaz/marza";
import { ETYKIETY_DOSTARCZENIA_CRM } from "@/lib/sprzedaz/crm";
import { marzaZamowienia } from "@/lib/sprzedaz/serwer";
import { akcjaHurtownia, akcjaStatus, akcjaZwrot } from "../akcje";

export const dynamic = "force-dynamic";

const dec = (v: { toString(): string } | null) => (v == null ? null : Number(v.toString()));

export default async function ZamowienieKlienta({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!bazaDostepna()) notFound();
  const z = await db().zamowienieKlienta.findUnique({
    where: { id },
    include: {
      zapytanie: { select: { numer: true, konfiguracjaStatus: true } }, pozycje: { orderBy: { id: "asc" } }, platnosci: { orderBy: { utworzono: "desc" } },
      wpisy: { orderBy: { utworzono: "asc" } }, zdarzeniaCrm: { orderBy: { utworzono: "asc" } },
      zamowieniaHurtowni: { include: { pozycje: { select: { ilosc: true, cenaZakupuNetto: true } }, hurtownia: { select: { nazwa: true } } }, orderBy: { utworzono: "asc" } },
    },
  });
  if (!z) notFound();
  const hurtownie = z.status === "OPLACONE" ? await db().hurtownia.findMany({ where: { aktywna: true }, orderBy: { nazwa: "asc" }, select: { id: true, nazwa: true, email: true, demo: true } }) : [];
  const saldo = z.wpisy.reduce((s, w) => s + w.kwotaGrosze, 0);
  const m = marzaZamowienia(z);
  const termin = terminOdstapienia(z.dostarczono);
  const historia = (Array.isArray(z.historia) ? z.historia : []) as unknown as WpisHistorii[];
  return (
    <>
      <Link href="/panel/sprzedaz" className="link text-sm">← Sprzedaż i płatności</Link>
      <div className="mt-3"><TytulPanelu tytul={`Zamówienie ${z.numer}`} opis={`zapytanie ${z.zapytanie.numer} · status: ${ETYKIETY_ZAMOWIENIA_KLIENTA[z.status]}`} akcje={z.demo ? <Demo /> : undefined} /></div>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="karta p-4 text-sm"><p className="text-pomocniczy">Kwota brutto</p><p className="text-xl font-bold">{zlote(z.kwotaBruttoGrosze)}</p><p>Wpłacono (saldo): <strong>{zlote(saldo)}</strong></p></div>
        <div className="karta p-4 text-sm"><p className="text-pomocniczy">Klient</p><p>{z.konsument ? "konsument (prawo odstąpienia 14 dni)" : "firma"}</p><p>{z.odbiorca ?? "dane usunięte"}{z.ulica ? `, ${z.ulica}, ${z.kodPocztowy} ${z.miejscowosc}` : ""}</p><p>{z.telefon ? `tel. ${z.telefon}` : ""}</p></div>
        <div className="karta p-4 text-sm"><p className="text-pomocniczy">Regulamin i odstąpienie</p><p>Regulamin wersja {z.regulaminWersja}, zaakceptowano {dataGodzina(z.regulaminZaakceptowano)}</p>
          <p>Dostarczono: {z.dostarczono ? dataGodzina(z.dostarczono) : "–"}</p><p>Termin odstąpienia: {termin ? data(termin) : z.konsument ? "liczony od dostawy" : "nie dotyczy"}</p>{z.odstapiono && <p>Odstąpiono: {dataGodzina(z.odstapiono)}</p>}</div>
      </div>

      <Sekcja tytul="Pozycje i marża">
        <Tabela naglowki={["Nazwa", "Ilość", "Cena brutto", "Cena netto", "VAT", "Zakup netto", "Źródło ceny"]}>
          {z.pozycje.map((p) => (
            <tr key={p.id}>
              <td className="px-4 py-2">{p.nazwa}</td><td className="px-4 py-2">{p.ilosc.toString().replace(".", ",")} {p.jednostka}</td>
              <td className="px-4 py-2">{kwotaDokladna(dec(p.cenaBrutto))}</td><td className="px-4 py-2">{kwotaDokladna(dec(p.cenaNetto))}</td>
              <td className="px-4 py-2">{p.vatProc != null ? `${p.vatProc.toString()}%` : "do ustalenia"}</td><td className="px-4 py-2">{kwotaDokladna(dec(p.cenaZakupuNetto))}</td><td className="px-4 py-2 text-xs">{p.zrodloCeny}</td>
            </tr>
          ))}
        </Tabela>
        <p className="mt-2 text-sm">Sprzedaż netto: <strong>{kwotaRaportu(m.sprzedazNetto)}</strong> · zakup netto: <strong>{kwotaRaportu(m.zakupNetto)}</strong>{m.zrodloZakupu && ` (${m.zrodloZakupu === "zamowienie_hurtowni" ? "z zamówienia w hurtowni" : "z cennika w chwili zamówienia"})`} · marża: <strong>{kwotaRaportu(m.marzaNetto)}</strong>{m.marzaProc && ` (${m.marzaProc.replace(".", ",")}%)`}</p>
        {m.braki.length > 0 && <p className="text-xs text-amber-800">Do weryfikacji: {m.braki.join(", ")}.</p>}
      </Sekcja>

      <Sekcja tytul="Zmiana statusu" opis="Statusy płatności ustawia księga po powiadomieniu operatora; „zamówione” – wysłanie zamówienia do hurtowni; „odstąpienie” – oświadczenie klienta w strefie. Anulowanie i zwrot wymagają zwrotu wpłat.">
        {PRZEJSCIA_RECZNE[z.status].length === 0 ? <p className="text-sm text-pomocniczy">Brak ręcznych przejść z tego statusu.</p> : (
          <div className="karta space-y-3 p-5">
            {PRZEJSCIA_RECZNE[z.status].map((na) => (
              <FormularzAkcji key={na} akcja={akcjaStatus.bind(null, z.id, na)} przycisk={`→ ${ETYKIETY_ZAMOWIENIA_KLIENTA[na]}`} drugi={na === "ANULOWANE"} className="flex flex-wrap items-center gap-3">
                <input name="uwaga" className="pole min-h-10 w-72" placeholder="uwaga (opcjonalnie)" maxLength={300} aria-label={`Uwaga do zmiany na ${ETYKIETY_ZAMOWIENIA_KLIENTA[na]}`} />
                {na === "DOSTARCZONE" && (
                  <label className="flex items-center gap-2 text-sm">Data dostawy
                    <input type="date" name="dostarczono" className="pole min-h-10" defaultValue={dzienWarszawa()} max={dzienWarszawa()} required />
                  </label>
                )}
              </FormularzAkcji>
            ))}
          </div>
        )}
      </Sekcja>

      {z.status === "OPLACONE" && (
        <Sekcja tytul="Zamów w hurtowni" opis="Zamówienie z pozycji zestawu (bez montażu) z dostawą na adres klienta, wysyłane e-mailem (skrzynka nadawcza – dostawca e-mail to atrapa).">
          <div className="karta p-5">
            {hurtownie.length === 0 ? <p className="text-sm text-pomocniczy">Brak aktywnych hurtowni.</p> : (
              <FormularzAkcji akcja={akcjaHurtownia.bind(null, z.id)} przycisk="Zamów i wyślij" className="flex flex-wrap items-end gap-3">
                <div><label className="etykieta" htmlFor="h">Hurtownia</label><select id="h" name="hurtowniaId" className="pole w-72">{hurtownie.map((h) => <option key={h.id} value={h.id}>{h.nazwa}{h.demo ? " (demo)" : ""}{h.email ? "" : " – brak e-mail"}</option>)}</select></div>
              </FormularzAkcji>
            )}
          </div>
        </Sekcja>
      )}
      {z.zamowieniaHurtowni.length > 0 && (
        <Sekcja tytul="Zamówienia w hurtowni">
          <ul className="space-y-1 text-sm">{z.zamowieniaHurtowni.map((h) => <li key={h.id}><Link className="link" href={`/panel/zamowienia/${h.id}`}>{h.numer}</Link> · {h.hurtownia.nazwa} · {ETYKIETY_STATUSU_ZAMOWIENIA[h.status]}</li>)}</ul>
        </Sekcja>
      )}

      <Sekcja tytul="Płatności i księga" opis="Każda wpłata i zwrot to niezmienialny wpis; saldo = suma wpisów.">
        <Tabela naglowki={["Kiedy", "Rodzaj", "Kwota", "Opis", "Kto"]}>
          {z.wpisy.map((w) => <tr key={w.id}><td className="px-4 py-2">{dataGodzina(w.utworzono)}</td><td className="px-4 py-2">{w.rodzaj === "WPLATA" ? "wpłata" : "zwrot"}{w.demo ? " (demo)" : ""}</td><td className="px-4 py-2">{zlote(w.kwotaGrosze)}</td><td className="px-4 py-2">{w.opis}</td><td className="px-4 py-2">{w.kto}</td></tr>)}
        </Tabela>
        <ul className="mt-3 space-y-1 text-xs text-pomocniczy">{z.platnosci.map((p) => <li key={p.id}>{dataGodzina(p.utworzono)} · {p.rodzaj.toLowerCase()} {zlote(p.kwotaGrosze)} · {p.status.toLowerCase()} · {p.operator}{p.testowa ? " (test)" : ""}</li>)}</ul>
        {saldo > 0 && (
          <div className="karta mt-4 p-5">
            <FormularzAkcji akcja={akcjaZwrot.bind(null, z.id)} przycisk="Zaksięguj zwrot" className="flex flex-wrap items-end gap-3" potwierdz="Zaksięgować zwrot dla klienta?">
              <input type="hidden" name="klucz" value={randomUUID()} />
              <div><label className="etykieta" htmlFor="kwota">Kwota zwrotu [zł]</label><input id="kwota" name="kwota" className="pole w-40" inputMode="decimal" required /></div>
              <div><label className="etykieta" htmlFor="uz">Uzasadnienie</label><input id="uz" name="uzasadnienie" className="pole w-80" required minLength={5} maxLength={300} placeholder="np. odstąpienie od umowy" /></div>
            </FormularzAkcji>
            <p className="mt-2 text-xs text-pomocniczy">Atrapa operatora: zwrot jest zapisem w księdze, bez przelewu.</p>
          </div>
        )}
      </Sekcja>

      <Sekcja tytul="Zdarzenia CRM" opis="Łącznik CRM (mock) – kolejka z ponawianiem (cron /api/cron/kolejka).">
        {z.zdarzeniaCrm.length === 0 ? <p className="text-sm text-pomocniczy">Brak zdarzeń.</p> : (
          <ul className="space-y-1 text-sm">{z.zdarzeniaCrm.map((e) => <li key={e.id}>{dataGodzina(e.utworzono)} · {e.rodzaj} · {(e.dane as { zamowienie?: { status?: string } }).zamowienie?.status ?? ""} · <strong>{ETYKIETY_DOSTARCZENIA_CRM[e.status]}</strong> ({e.proby} pr.){e.odpowiedz ? ` – ${e.odpowiedz}` : ""}</li>)}</ul>
        )}
      </Sekcja>

      <Sekcja tytul="Historia">
        <ul className="space-y-1 text-sm">{historia.map((h, i) => <li key={i}>{dataGodzina(h.kiedy)} · <strong>{ETYKIETY_ZAMOWIENIA_KLIENTA[h.status] ?? h.status}</strong> · {h.kto}{h.uwaga ? ` – ${h.uwaga}` : ""}</li>)}</ul>
      </Sekcja>
    </>
  );
}
