import Link from "next/link";
import type { StatusKontaInstalatora } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { Tabela, TytulPanelu } from "@/components/panel/Powloka";
import { Demo, Odznaka } from "@/components/ui/Odznaka";
import { ETYKIETY_KONTA } from "@/lib/instalatorzy/statusy";
import { formatNip } from "@/lib/instalatorzy/nip";
import { ETYKIETY_STATUSU_PLIKU } from "@/lib/pliki/dostep";
import { data, dataGodzina } from "@/lib/format";
import { wojewodztwa } from "@/lib/demo/regiony";
import { DecyzjaKonta, NowyLink, OcenaDokumentu, SprawdzenieNip } from "@/app/(panele)/panel/instalatorzy/Formularze";

export const odznakaKonta = (s: StatusKontaInstalatora) => (s === "AKTYWNY" ? "ok" : s === "ZGLOSZONY" ? "weryfikacja" : "blad") as "ok" | "weryfikacja" | "blad";
const dniDo = (d: Date) => Math.ceil((d.getTime() - Date.now()) / 86400_000);
const nazwaWoj = (id: string) => wojewodztwa.find((w) => w.id === id)?.nazwa ?? id;

/** Lista firm z bazy: najpierw zgłoszenia do weryfikacji. */
export async function InstalatorzyZBazy() {
  const lista = await db().instalator.findMany({
    orderBy: [{ statusKonta: "asc" }, { zgloszono: "desc" }],
    include: { certyfikaty: { orderBy: { wazneDo: "asc" } }, _count: { select: { uzytkownicy: true } } },
  });
  const doWeryfikacji = lista.filter((i) => i.statusKonta === "ZGLOSZONY").length;
  return (
    <>
      <TytulPanelu tytul="Instalatorzy" opis={`${lista.length} firm w bazie, ${doWeryfikacji} zgłoszeń czeka na weryfikację. Ostrzeżenie: dokument ważny krócej niż 30 dni.`} />
      <Tabela naglowki={["Firma", "NIP", "Status konta", "Zgłoszono", "Dokumenty", "Konto"]}>
        {lista.length === 0 && <tr><td colSpan={6} className="px-4 py-6 text-pomocniczy">Brak firm.</td></tr>}
        {lista.map((i) => (
          <tr key={i.id}>
            <td className="px-4 py-3"><Link className="link" href={`/panel/instalatorzy/${i.id}`}>{i.nazwa}</Link> {i.demo && <Demo />}</td>
            <td className="px-4 py-3 whitespace-nowrap">{formatNip(i.nip)}{i.nipSprawdzono && <span className="ml-1 text-xs text-dotacja">✓ sprawdzony</span>}</td>
            <td className="px-4 py-3"><Odznaka rodzaj={odznakaKonta(i.statusKonta)}>{ETYKIETY_KONTA[i.statusKonta]}</Odznaka>{i.wstrzymany && <> <Odznaka rodzaj="weryfikacja">wstrzymany</Odznaka></>}</td>
            <td className="px-4 py-3 whitespace-nowrap">{data(i.zgloszono)}</td>
            <td className="px-4 py-3 text-xs">
              {i.certyfikaty.length === 0 ? "brak" : i.certyfikaty.map((c) => (
                <div key={c.id}>{c.nazwa}: {c.wazneDo ? data(c.wazneDo) : "data do uzupełnienia"} {c.wazneDo && dniDo(c.wazneDo) <= 30 && <Odznaka rodzaj="blad">{dniDo(c.wazneDo) < 0 ? "wygasł" : `wygasa za ${dniDo(c.wazneDo)} dni`}</Odznaka>}</div>
              ))}
            </td>
            <td className="px-4 py-3">{i._count.uzytkownicy > 0 ? "tak" : "brak"}</td>
          </tr>
        ))}
      </Tabela>
    </>
  );
}

const REJESTRY = [
  ["Biała lista VAT (wykaz podatników)", "https://www.podatki.gov.pl/wykaz-podatnikow-vat-wyszukiwarka"],
  ["CEIDG", "https://aplikacja.ceidg.gov.pl/ceidg/ceidg.public.ui/search.aspx"],
  ["KRS", "https://wyszukiwarka-krs.ms.gov.pl/"],
] as const;

export async function InstalatorZBazy({ id }: { id: string }) {
  const i = await db().instalator.findUnique({
    where: { id },
    include: {
      certyfikaty: { include: { plik: true }, orderBy: { utworzono: "asc" } }, obszary: true,
      uzytkownicy: { select: { id: true, email: true, hasloHash: true, tokeny: { where: { cel: "aktywacja" }, orderBy: { utworzono: "desc" }, take: 1 } } },
    },
  });
  if (!i) return null;
  const historia = await db().logAudytu.findMany({ where: { obiekt: "Instalator", obiektId: id }, orderBy: { kiedy: "desc" }, take: 30 });
  const opcje: [string, string][] = i.statusKonta === "ZGLOSZONY" ? [["AKTYWNY", "Aktywuj konto"], ["ODRZUCONY", "Odrzuć zgłoszenie"]]
    : i.statusKonta === "AKTYWNY" ? [["ZAWIESZONY", "Zawieś konto"]]
    : i.statusKonta === "ZAWIESZONY" ? [["AKTYWNY", "Przywróć konto"]] : [["ZGLOSZONY", "Rozpatrz ponownie"]];
  const konto = i.uzytkownicy[0];
  return (
    <>
      <Link href="/panel/instalatorzy" className="link text-sm">← Instalatorzy</Link>
      <div className="mt-3"><TytulPanelu tytul={i.nazwa} opis={`NIP ${formatNip(i.nip)} · zgłoszono ${dataGodzina(i.zgloszono)}`} akcje={<div className="flex items-center gap-2"><Odznaka rodzaj={odznakaKonta(i.statusKonta)}>{ETYKIETY_KONTA[i.statusKonta]}</Odznaka>{i.demo && <Demo />}</div>} /></div>
      <div className="grid gap-6 lg:grid-cols-[1fr_380px] [&>*]:min-w-0">
        <div className="space-y-6">
          <section className="karta p-5">
            <h2 className="mb-3 text-lg">Dane firmy</h2>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div><dt className="text-pomocniczy">Adres</dt><dd className="font-semibold">{i.adres ?? "brak"}</dd></div>
              <div><dt className="text-pomocniczy">Osoba kontaktowa</dt><dd className="font-semibold">{i.osobaKontaktowa ?? "brak"}</dd></div>
              <div><dt className="text-pomocniczy">Telefon</dt><dd className="font-semibold">{i.telefon ?? "brak"}</dd></div>
              <div><dt className="text-pomocniczy">E-mail</dt><dd className="font-semibold">{i.email ?? "brak"}</dd></div>
              <div><dt className="text-pomocniczy">Województwa</dt><dd className="font-semibold">{i.obszary.map((o) => nazwaWoj(o.wojewodztwoId) + (o.powiatId ? ` (pow. ${o.powiatId})` : "")).join(", ") || "brak"}</dd></div>
              <div><dt className="text-pomocniczy">Powiaty ze zgłoszenia (do ustawienia ręcznie)</dt><dd className="font-semibold">{i.obszarUwagi ?? "—"}</dd></div>
              <div><dt className="text-pomocniczy">Kategorie</dt><dd className="font-semibold">{i.kategorie.join(", ") || "brak"}</dd></div>
              <div><dt className="text-pomocniczy">Deklarowany odbiór zapytań</dt><dd className="font-semibold">{i.odbiorZgloszony ?? "—"}</dd></div>
              <div><dt className="text-pomocniczy">Umowa zaakceptowana</dt><dd className="font-semibold">{i.umowaZaakceptowano ? dataGodzina(i.umowaZaakceptowano) : "brak"} <span className="font-normal text-pomocniczy">(treść umowy do wgrania przez admina)</span></dd></div>
            </dl>
          </section>
          <section className="karta p-5">
            <h2 className="mb-3 text-lg">Uprawnienia, certyfikaty i polisa OC</h2>
            {i.certyfikaty.length === 0 && <p className="text-sm text-pomocniczy">Brak dokumentów.</p>}
            <ul className="space-y-4 text-sm">
              {i.certyfikaty.map((c) => (
                <li key={c.id} className="rounded-xl border border-ramka p-3">
                  <p className="font-semibold">{c.nazwa} <span className="font-normal text-pomocniczy">· ważne do {c.wazneDo ? data(c.wazneDo) : "do uzupełnienia"}</span></p>
                  {c.plik ? (
                    <>
                      <p className="mt-1"><a className="link" href={`/api/pliki/${c.plik.id}`}>Pobierz: {c.plik.nazwa}</a> <span className="text-pomocniczy">({Math.ceil(c.plik.rozmiar / 1024)} kB)</span> · <Odznaka rodzaj={c.plik.status === "ZIELONY" ? "ok" : c.plik.status === "CZERWONY" ? "blad" : "weryfikacja"}>{ETYKIETY_STATUSU_PLIKU[c.plik.status]}</Odznaka>{c.plik.notatka && <span className="ml-1 text-pomocniczy">{c.plik.notatka}</span>}</p>
                      <OcenaDokumentu instalatorId={i.id} plikId={c.plik.id} />
                    </>
                  ) : <p className="mt-1 text-pomocniczy">Bez pliku.</p>}
                </li>
              ))}
            </ul>
          </section>
          <section className="karta p-5">
            <h2 className="mb-3 text-lg">Historia</h2>
            <ol className="space-y-1 text-sm">
              {historia.map((h) => {
                const m = (h.zmiany ?? {}) as Record<string, unknown>;
                return <li key={h.id}><span className="text-pomocniczy">{dataGodzina(h.kiedy)}</span> · {h.akcja}{m.kto ? ` · ${String(m.kto)}` : ""}{m.po ? ` → ${String(m.po)}` : ""}{m.powod ? ` (${String(m.powod)})` : ""}</li>;
              })}
            </ol>
          </section>
        </div>
        <aside className="space-y-6">
          <section className="karta p-5">
            <h2 className="mb-2 text-lg">Weryfikacja NIP</h2>
            <p className="mb-3 text-sm text-pomocniczy">Sprawdź ręcznie w rejestrach (bez automatycznego połączenia z API):</p>
            <ul className="mb-3 space-y-1 text-sm">{REJESTRY.map(([n, u]) => <li key={u}><a className="link" href={u} target="_blank" rel="noopener noreferrer">{n}</a></li>)}</ul>
            {i.nipSprawdzono ? (
              <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">Sprawdzony {dataGodzina(i.nipSprawdzono)} ({i.nipSprawdzil}): {i.notatkaWeryfikacji}</p>
            ) : <SprawdzenieNip id={i.id} />}
          </section>
          <section className="karta p-5">
            <h2 className="mb-3 text-lg">Decyzja</h2>
            {i.powodOdrzucenia && <p className="mb-3 text-sm text-pomocniczy">Ostatni powód: {i.powodOdrzucenia}</p>}
            <DecyzjaKonta id={i.id} opcje={opcje} />
          </section>
          <section className="karta p-5">
            <h2 className="mb-3 text-lg">Konto w panelu</h2>
            {!konto ? <p className="text-sm text-pomocniczy">Konto powstaje przy aktywacji (e-mail firmy).</p> : (
              <div className="space-y-3 text-sm">
                <p>{konto.email} · {konto.hasloHash ? <Odznaka rodzaj="ok">hasło ustawione</Odznaka> : <Odznaka rodzaj="weryfikacja">czeka na ustawienie hasła</Odznaka>}</p>
                {konto.tokeny[0] && <p className="text-pomocniczy">Ostatni link: {dataGodzina(konto.tokeny[0].utworzono)}, {konto.tokeny[0].uzyto ? "wykorzystany/nieważny" : `ważny do ${dataGodzina(konto.tokeny[0].wygasa)}`}</p>}
                {i.statusKonta === "AKTYWNY" && <NowyLink id={i.id} maHaslo={!!konto.hasloHash} />}
                <p className="text-xs text-pomocniczy">E-maile (atrapa) zobaczysz w <Link className="link" href="/panel/emaile">skrzynce nadawczej</Link> – tokeny w linkach są tam ukryte.</p>
              </div>
            )}
          </section>
        </aside>
      </div>
    </>
  );
}
