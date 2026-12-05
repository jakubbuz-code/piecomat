import Link from "next/link";
import { TytulPanelu } from "@/components/panel/Powloka";
import { KomunikatDemo } from "@/components/panel/nadzor/Wspolne";
import { FormularzAkcji } from "@/components/panel/portfel/FormularzAkcji";
import { OdznakaFaktury } from "@/components/panel/portfel/Wspolne";
import { Demo } from "@/components/ui/Odznaka";
import { bazaDostepna, db } from "@/lib/db";
import { dataGodzina } from "@/lib/format";
import { wymagajRoli } from "@/lib/sesja";
import { zlote } from "@/lib/portfel/ustawienia";
import { statusFaktury, wyslijFakture } from "../akcje";

export const dynamic = "force-dynamic";

export default async function FakturyNadzor() {
  await wymagajRoli("nadzor", "admin");
  if (!bazaDostepna()) return <KomunikatDemo>Faktury wymagają bazy danych.</KomunikatDemo>;
  const lista = await db().faktura.findMany({ orderBy: { utworzono: "desc" }, take: 200, include: { instalator: { select: { nazwa: true } } } });
  return (
    <>
      <TytulPanelu tytul="Faktury i KSeF" opis="Faktura robocza → wysyłka do KSeF (nadanie numeru) → przyjęta z numerem KSeF albo odrzucona z komunikatem." />
      <nav className="mb-2 flex gap-2">
        <Link href="/panel/portfel" className="rounded-full border border-popiol bg-white px-4 py-2 text-sm font-semibold">Salda i ustawienia</Link>
        <span className="rounded-full border border-granat bg-granat px-4 py-2 text-sm font-semibold text-biel">Faktury i KSeF</span>
      </nav>
      <KomunikatDemo>KSeF: atrapa (bez połączenia z prawdziwym systemem). Numery KSeF z atrapy zawierają słowo „ATRAPA”. Korekty faktur i tryb awaryjny KSeF – do zbudowania po decyzji o sposobie integracji.</KomunikatDemo>
      {!lista.length ? <p className="karta mt-6 p-6 text-center text-pomocniczy">Brak faktur. Fakturę roboczą tworzy się przy opłaconym doładowaniu w portfelu firmy.</p> : (
        <ul className="mt-6 space-y-3">
          {lista.map((f) => (
            <li key={f.id} className="karta grid gap-4 p-5 lg:grid-cols-[1fr_auto] [&>*]:min-w-0">
              <div className="space-y-1 text-sm">
                <p className="flex flex-wrap items-center gap-2"><strong className="text-base">{f.numer ?? "Faktura robocza (bez numeru)"}</strong> <OdznakaFaktury status={f.status} /> {f.demo && <Demo />}</p>
                <p>{f.instalator?.nazwa ?? "—"} · {f.rodzaj} · brutto <strong>{zlote(f.bruttoGrosze)}</strong> (netto {zlote(f.nettoGrosze)}, VAT {f.stawkaVatProc}% {zlote(f.vatGrosze)})</p>
                <p className="text-pomocniczy">Utworzył {f.utworzyl} · {dataGodzina(f.utworzono)}{f.wyslano ? ` · wysłano ${dataGodzina(f.wyslano)}` : ""}{f.srodowiskoKsef ? ` · środowisko: ${f.srodowiskoKsef}` : ""}</p>
                {f.numerKsef && <p>Numer KSeF: <code>{f.numerKsef}</code></p>}
                {f.komunikatKsef && <p className="font-semibold text-red-700">{f.komunikatKsef}</p>}
              </div>
              <div className="flex flex-wrap items-start gap-2">
                {f.status === "ROBOCZA" && <FormularzAkcji akcja={wyslijFakture.bind(null, f.id)} przycisk="Wystaw i wyślij do KSeF" className="" />}
                {f.status === "WYSLANA" && <FormularzAkcji akcja={statusFaktury.bind(null, f.id)} przycisk="Sprawdź status w KSeF" className="" />}
                <a className="przycisk-drugi" href={`/api/faktury/${f.id}/pdf`}>PDF</a>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
