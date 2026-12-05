import { TytulPanelu } from "@/components/panel/Powloka";
import { Demo } from "@/components/ui/Odznaka";
import { KomunikatDemo, Pigulki, Sekcja } from "@/components/panel/nadzor/Wspolne";
import { FormularzStawek, HistoriaStawki, type PozycjaFormularza } from "@/components/panel/cenniki/FormularzStawek";
import { wymagajRoli } from "@/lib/sesja";
import { bazaDostepna } from "@/lib/db";
import { historiaStawki, normalizujPowiat, pozycjeZBazy, regionyInstalatora, wszystkieStawki } from "@/lib/cenniki/serwer";
import { aktualneStawki, normalizuj, odchylenieProc, wybierzStawke } from "@/lib/cenniki/wybor";
import { dataGodzina, kwota } from "@/lib/format";
import { zapiszMojCennik } from "./akcje";

export const dynamic = "force-dynamic";

type SP = { woj?: string; powiat?: string; historia?: string };

export default async function CennikInstalatora({ searchParams }: { searchParams: Promise<SP> }) {
  const sesja = await wymagajRoli("instalator", "admin");
  const naglowek = <TytulPanelu tytul="Mój cennik prac" opis="Własne stawki za prace montażowe używane w kalkulatorze i wycenach." akcje={bazaDostepna() ? undefined : <Demo />} />;
  if (!bazaDostepna()) return <>{naglowek}<KomunikatDemo>Cennik jest przechowywany w bazie danych. Uruchom aplikację z bazą (DATABASE_URL) i seedem.</KomunikatDemo></>;
  const id = sesja.instalatorId;
  if (!id) return <>{naglowek}<KomunikatDemo>To konto nie jest przypisane do firmy instalatorskiej.</KomunikatDemo></>;

  const sp = await searchParams;
  const [regiony, pozycje, moje, regionalne] = await Promise.all([
    regionyInstalatora(id), pozycjeZBazy(), wszystkieStawki({ instalatorId: id }), wszystkieStawki({ instalatorId: null }),
  ]);
  const region = regiony.find((r) => r.wojewodztwoId === sp.woj);
  const powiatParam = normalizujPowiat(sp.powiat);
  const powiat = region && powiatParam && (region.calosc || region.powiaty.includes(powiatParam)) ? powiatParam : null;
  const nieznanyPowiat = !!(region && powiatParam && !powiat);

  const adres = (o: { woj?: string; powiat?: string | null; historia?: string }) => {
    const q = new URLSearchParams();
    if (o.woj) q.set("woj", o.woj);
    if (o.powiat) q.set("powiat", o.powiat);
    if (o.historia) q.set("historia", o.historia);
    const t = q.toString();
    return `/instalator/cennik${t ? `?${t}` : ""}`;
  };

  const aktualne = aktualneStawki(moje);
  const wZakresie = (klucz: string) => aktualne.find((r) =>
    r.pozycja === klucz && normalizuj(r.woj) === normalizuj(region?.nazwa) && normalizujPowiat(r.powiat) === powiat);

  const wiersze: PozycjaFormularza[] = pozycje.map((p) => {
    const moja = wZakresie(p.klucz);
    const reg = region ? wybierzStawke(regionalne, { pozycja: p.klucz, woj: region.nazwa, powiat, instalatorId: null }) : null;
    return {
      id: p.id, nazwa: p.nazwa, jednostka: p.jednostka, obecna: moja?.kwota ?? null, demo: !!moja?.demo && moja.kwota != null,
      odniesienie: reg ? { tekst: reg.kwota == null ? "brak (wycena po kontakcie)" : `${kwota(reg.kwota)} · ${reg.czyj}`, odchylenie: odchylenieProc(moja?.kwota ?? null, reg.kwota) } : undefined,
      linkHistorii: adres({ woj: region?.wojewodztwoId, powiat, historia: p.id }),
    };
  });

  const zakladki = [
    { href: adres({}), etykieta: "Ogólna (cały obszar)", aktywna: !region },
    ...regiony.flatMap((r) => [
      { href: adres({ woj: r.wojewodztwoId }), etykieta: `woj. ${r.nazwa}`, aktywna: region?.wojewodztwoId === r.wojewodztwoId && !powiat },
      ...[...new Set([...r.powiaty, ...aktualne.filter((a) => normalizuj(a.woj) === normalizuj(r.nazwa) && a.powiat).map((a) => normalizujPowiat(a.powiat)!)])]
        .map((p) => ({ href: adres({ woj: r.wojewodztwoId, powiat: p }), etykieta: `pow. ${p}`, aktywna: region?.wojewodztwoId === r.wojewodztwoId && powiat === p })),
    ]),
  ];
  const zCaloscia = regiony.filter((r) => r.calosc);

  const pozHist = sp.historia ? pozycje.find((p) => p.id === sp.historia) : undefined;
  const historia = pozHist ? await historiaStawki(pozHist.id, { instalatorId: id, wojewodztwoId: region?.wojewodztwoId ?? null, powiat }) : [];
  const nazwaZakresu = powiat ? `Powiat ${powiat} (${region!.nazwa})` : region ? `Województwo ${region.nazwa}` : "Stawka ogólna (cały obszar działania)";

  return (
    <>
      {naglowek}
      <div className="karta mb-6 p-5 text-sm">
        <h2 className="mb-2 text-lg">Kolejność użycia cenników w kalkulatorze</h2>
        <ol className="list-decimal space-y-1 pl-5">
          <li>Twoja stawka dla powiatu</li><li>Twoja stawka dla województwa</li><li>Twoja stawka ogólna</li>
          <li>Cennik regionalny Piecomatu (powiat, potem województwo)</li><li>Brak cennika: „wycena po kontakcie”</li>
        </ol>
        <p className="mt-2 text-pomocniczy">Klient widzi, czyj cennik został użyty. Każda zmiana zapisuje się w historii.</p>
      </div>
      {aktualne.some((r) => r.demo && r.kwota != null) && <div className="mb-4"><KomunikatDemo>Część stawek to dane pokazowe (oznaczone „demo”).</KomunikatDemo></div>}
      {regiony.length === 0 && <div className="mb-4"><KomunikatDemo>Nie masz jeszcze obszaru działania ani przydziałów – możesz ustawić tylko stawkę ogólną.</KomunikatDemo></div>}
      {nieznanyPowiat && <div className="mb-4"><KomunikatDemo>Ten powiat nie należy do Twojego obszaru działania.</KomunikatDemo></div>}

      <Pigulki pozycje={zakladki} />
      {zCaloscia.length > 0 && (
        <form method="get" className="mb-4 flex flex-wrap items-end gap-2">
          <div><label className="etykieta" htmlFor="woj">Województwo</label>
            <select id="woj" name="woj" className="pole !min-h-10" defaultValue={region?.wojewodztwoId ?? zCaloscia[0].wojewodztwoId}>
              {zCaloscia.map((r) => <option key={r.wojewodztwoId} value={r.wojewodztwoId}>{r.nazwa}</option>)}
            </select></div>
          <div><label className="etykieta" htmlFor="powiat">Stawki dla powiatu</label>
            <input id="powiat" name="powiat" className="pole !min-h-10" placeholder="np. wielicki" maxLength={60} required /></div>
          <button className="przycisk-drugi min-h-10" type="submit">Otwórz</button>
        </form>
      )}

      <Sekcja tytul={nazwaZakresu} opis={region ? undefined : "Stawka ogólna obowiązuje we wszystkich regionach, w których nie masz stawki dla województwa lub powiatu."}>
        <FormularzStawek
          key={`${region?.wojewodztwoId ?? ""}|${powiat ?? ""}`}
          akcja={zapiszMojCennik}
          pozycje={wiersze}
          ukryte={{ wojewodztwoId: region?.wojewodztwoId ?? "", powiat: powiat ?? "" }}
          kolumnaOdniesienia={region ? "Cennik regionalny" : undefined}
        />
      </Sekcja>

      {pozHist && (
        <HistoriaStawki
          tytul={`Historia: ${pozHist.nazwa} – ${nazwaZakresu}`}
          zamknij={adres({ woj: region?.wojewodztwoId, powiat })}
          wiersze={historia.map((h) => ({ id: h.id, kiedy: dataGodzina(h.obowiazujeOd), kwota: h.kwotaBrutto == null ? "usunięta (brak stawki)" : kwota(Number(h.kwotaBrutto)), zmienil: h.zmienil ?? "—", demo: h.demo }))}
        />
      )}
    </>
  );
}
