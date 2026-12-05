import Link from "next/link";
import { Demo } from "@/components/ui/Odznaka";
import { TytulPanelu } from "@/components/panel/Powloka";
import { KomunikatDemo, Pigulki, Sekcja } from "@/components/panel/nadzor/Wspolne";
import { FormularzStawek, HistoriaStawki, type PozycjaFormularza } from "@/components/panel/cenniki/FormularzStawek";
import { wymagajRoli } from "@/lib/sesja";
import { bazaDostepna, db } from "@/lib/db";
import { historiaStawki, normalizujPowiat, pozycjeZBazy, wszystkieStawki } from "@/lib/cenniki/serwer";
import { aktualneStawki, normalizuj, odchylenieProc } from "@/lib/cenniki/wybor";
import { dataGodzina, kwota } from "@/lib/format";
import { zapiszCennikRegionalny } from "./akcje";

export const dynamic = "force-dynamic";

type SP = { woj?: string; powiat?: string; historia?: string };

export default async function Cenniki({ searchParams }: { searchParams: Promise<SP> }) {
  await wymagajRoli("nadzor", "admin");
  if (!bazaDostepna()) {
    return (
      <>
        <TytulPanelu tytul="Cenniki prac" opis="Cennik regionalny: pozycje prac × województwo / powiat." akcje={<Demo />} />
        <KomunikatDemo>Cenniki prac są przechowywane w bazie danych. Uruchom aplikację z bazą (DATABASE_URL) i seedem, aby zobaczyć stawki pokazowe.</KomunikatDemo>
      </>
    );
  }
  const sp = await searchParams;
  const [wojewodztwa, pozycje, regionalne] = await Promise.all([
    db().wojewodztwo.findMany({ orderBy: { nazwa: "asc" } }),
    pozycjeZBazy(),
    wszystkieStawki({ instalatorId: null }),
  ]);
  const woj = wojewodztwa.find((w) => w.id === sp.woj)
    ?? wojewodztwa.find((w) => regionalne.some((r) => normalizuj(r.woj) === normalizuj(w.nazwa)))
    ?? wojewodztwa[0];
  if (!woj) return <KomunikatDemo>Brak województw w bazie – uruchom seed.</KomunikatDemo>;
  const powiat = normalizujPowiat(sp.powiat);
  const aktualne = aktualneStawki(regionalne).filter((r) => normalizuj(r.woj) === normalizuj(woj.nazwa));
  const powiatyZeStawkami = [...new Set(aktualne.filter((r) => r.powiat && r.kwota != null).map((r) => normalizujPowiat(r.powiat)!))].sort((a, b) => a.localeCompare(b, "pl"));
  if (powiat && !powiatyZeStawkami.includes(powiat)) powiatyZeStawkami.push(powiat);

  const adres = (o: { powiat?: string | null; historia?: string }) => {
    const q = new URLSearchParams({ woj: woj.id });
    if (o.powiat) q.set("powiat", o.powiat);
    if (o.historia) q.set("historia", o.historia);
    return `/panel/cenniki?${q}`;
  };
  const wZakresie = (klucz: string, pw: string | null) =>
    aktualne.find((r) => r.pozycja === klucz && normalizujPowiat(r.powiat) === pw);

  const wiersze: PozycjaFormularza[] = pozycje.map((p) => {
    const moja = wZakresie(p.klucz, powiat);
    const wojewodzka = powiat ? wZakresie(p.klucz, null)?.kwota ?? null : null;
    return {
      id: p.id, nazwa: p.nazwa, jednostka: p.jednostka, obecna: moja?.kwota ?? null, demo: !!moja?.demo && moja.kwota != null,
      odniesienie: powiat ? { tekst: wojewodzka == null ? "brak stawki" : kwota(wojewodzka), odchylenie: odchylenieProc(moja?.kwota ?? null, wojewodzka) } : undefined,
      linkHistorii: adres({ powiat, historia: p.id }),
    };
  });

  const pozHist = sp.historia ? pozycje.find((p) => p.id === sp.historia) : undefined;
  const historia = pozHist ? await historiaStawki(pozHist.id, { instalatorId: null, wojewodztwoId: woj.id, powiat }) : [];

  return (
    <>
      <TytulPanelu
        tytul="Cenniki prac"
        opis="Cennik regionalny ustala nadzór: stawka za pozycję prac dla województwa, opcjonalnie dla powiatu (powiat nadpisuje województwo)."
        akcje={<Link href="/panel/cenniki/odchylenia" className="przycisk-drugi">Odchylenia stawek instalatorów</Link>}
      />
      <p className="mb-4 text-sm">Kolejność w kalkulatorze: stawka instalatora (powiat → województwo → ogólna) → cennik regionalny (powiat → województwo) → „wycena po kontakcie”. Każda zmiana zapisuje się jako nowy wpis w historii.</p>
      {aktualne.some((r) => r.demo && r.kwota != null) && <div className="mb-4"><KomunikatDemo>Część stawek w tym województwie to dane pokazowe (oznaczone „demo”). To nie są stawki rynkowe – zastąp je prawdziwymi.</KomunikatDemo></div>}

      <Pigulki pozycje={wojewodztwa.map((w) => ({ href: `/panel/cenniki?woj=${w.id}`, etykieta: w.nazwa, aktywna: w.id === woj.id }))} />

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <Pigulki pozycje={[
          { href: adres({}), etykieta: `całe województwo ${woj.nazwa}`, aktywna: !powiat },
          ...powiatyZeStawkami.map((p) => ({ href: adres({ powiat: p }), etykieta: `powiat ${p}`, aktywna: p === powiat })),
        ]} />
        <form method="get" className="mb-4 flex items-end gap-2">
          <input type="hidden" name="woj" value={woj.id} />
          <div><label className="etykieta" htmlFor="powiat">Nadpisanie dla powiatu</label>
            <input id="powiat" name="powiat" className="pole !min-h-10" placeholder="np. nowotarski" maxLength={60} required /></div>
          <button className="przycisk-drugi min-h-10" type="submit">Otwórz</button>
        </form>
      </div>

      <Sekcja tytul={powiat ? `Powiat ${powiat} (${woj.nazwa})` : `Województwo ${woj.nazwa}`}
        opis={powiat ? "Stawka powiatu nadpisuje stawkę województwa. Puste pole = obowiązuje stawka województwa." : undefined}>
        <FormularzStawek
          key={`${woj.id}|${powiat ?? ""}`}
          akcja={zapiszCennikRegionalny}
          pozycje={wiersze}
          ukryte={{ wojewodztwoId: woj.id, powiat: powiat ?? "" }}
          kolumnaOdniesienia={powiat ? "Stawka województwa" : undefined}
        />
      </Sekcja>

      {pozHist && (
        <HistoriaStawki
          tytul={`Historia: ${pozHist.nazwa} – ${powiat ? `powiat ${powiat}` : woj.nazwa}`}
          zamknij={adres({ powiat })}
          wiersze={historia.map((h) => ({ id: h.id, kiedy: dataGodzina(h.obowiazujeOd), kwota: h.kwotaBrutto == null ? "usunięta (brak stawki)" : kwota(Number(h.kwotaBrutto)), zmienil: h.zmienil ?? "—", demo: h.demo }))}
        />
      )}
    </>
  );
}
