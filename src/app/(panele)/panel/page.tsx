import Link from "next/link";
import { Demo } from "@/components/ui/Odznaka";
import { Kafel, Tabela, TytulPanelu } from "@/components/panel/Powloka";
import { KomunikatDemo, OdznakaStatusu, Sekcja, wygasa30 } from "@/components/panel/nadzor/Wspolne";
import { instalatorzy, zapytania } from "@/lib/demo/operacje";
import { produkty, kategoria } from "@/lib/demo/katalog";
import { dataGodzina, kwota } from "@/lib/format";
import { bazaDostepna, db } from "@/lib/db";
import { dzienWarszawa, poczatekDniaWarszawa } from "@/lib/czas";
import { listaDoWeryfikacji, sumaBrakow } from "@/lib/doWeryfikacji/serwer";

export const dynamic = "force-dynamic";

export default async function Pulpit() {
  if (bazaDostepna()) return PulpitZBazy();
  return <PulpitDemo />;
}

/** Pulpit z bazy: liczniki pracy nadzoru (zapytania, dostarczenia, instalatorzy, certyfikaty, braki danych). */
async function PulpitZBazy() {
  const teraz = new Date();
  const dzis = poczatekDniaWarszawa(dzienWarszawa(teraz));
  const za30 = new Date(teraz.getTime() + 30 * 86_400_000);
  const [nowe, reczne, bledy, doAkt, cert, ostatnie, braki] = await Promise.all([
    db().zapytanie.count({ where: { utworzono: { gte: dzis } } }),
    db().zapytanie.count({ where: { status: "DO_RECZNEGO_PRZYDZIALU" } }),
    db().zapytanie.count({ where: { dostarczenia: { some: { status: { in: ["BLAD", "PONAWIANE", "MAIL_AWARYJNY"] } }, none: { status: "DOSTARCZONE" } } } }),
    db().instalator.count({ where: { statusKonta: "ZGLOSZONY" } }),
    db().certyfikat.count({ where: { wazneDo: { lte: za30 }, instalator: { statusKonta: "AKTYWNY" } } }),
    db().zapytanie.findMany({ orderBy: { utworzono: "desc" }, take: 8, select: { numer: true, utworzono: true, status: true, kategoria: true, wojewodztwo: true, powiat: true } }),
    listaDoWeryfikacji(teraz).then(sumaBrakow).catch(() => null),
  ]);
  return (
    <>
      <TytulPanelu tytul="Pulpit nadzoru" opis="Bieżący stan serwisu." />
      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <Kafel etykieta="Zapytania dziś" wartosc={nowe} />
        <Kafel etykieta="Do ręcznego przydziału" wartosc={reczne} opis="Brak instalatora w obszarze" />
        <Kafel etykieta="Do weryfikacji (wszystkie braki)" wartosc={braki ?? "—"} opis="Produkty, ceny, reguły, treści" />
        <Kafel etykieta="Błędy dostarczenia" wartosc={bledy} opis="Bez udanego dostarczenia" />
        <Kafel etykieta="Instalatorzy do aktywacji" wartosc={doAkt} />
        <Kafel etykieta="Certyfikaty wygasające w 30 dni" wartosc={cert} opis="Aktywne firmy, także już wygasłe" />
      </div>
      <Sekcja tytul="Ostatnie zapytania">
        {ostatnie.length === 0 ? <p className="text-sm text-pomocniczy">Brak zapytań.</p> : (
          <Tabela naglowki={["Numer", "Data", "Status", "Kategoria", "Region"]}>
            {ostatnie.map((z) => (
              <tr key={z.numer}>
                <td className="px-4 py-3"><Link className="link" href={`/panel/zapytania/${z.numer}`}>{z.numer}</Link></td>
                <td className="px-4 py-3">{dataGodzina(z.utworzono.toISOString())}</td>
                <td className="px-4 py-3">{z.status.toLowerCase().replaceAll("_", " ")}</td>
                <td className="px-4 py-3">{z.kategoria ? kategoria(z.kategoria)?.nazwa ?? z.kategoria : "—"}</td>
                <td className="px-4 py-3">{z.wojewodztwo ? `${z.wojewodztwo}${z.powiat ? `, ${z.powiat}` : ""}` : "kod spoza słownika (do weryfikacji)"}</td>
              </tr>
            ))}
          </Tabela>
        )}
      </Sekcja>
      <Sekcja tytul="Skróty">
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {SKROTY.map((s) => <li key={s.href}><Link href={s.href} className="karta block p-4 font-semibold hover:border-granat/30">{s.e}</Link></li>)}
        </ul>
      </Sekcja>
    </>
  );
}

const SKROTY = [
  { href: "/panel/przydzialy", e: "Przydziel zapytania ręcznie" },
  { href: "/panel/do-weryfikacji", e: "Lista „do weryfikacji”" },
  { href: "/panel/instalatorzy", e: "Aktywuj instalatorów" },
  { href: "/panel/ceny", e: "Import cen z hurtowni" },
  { href: "/panel/schematy", e: "Zatwierdź schematy producentów" },
  { href: "/panel/moduly", e: "Przełączniki modułów" },
];

function PulpitDemo() {
  const dzis = zapytania.filter((z) => z.utworzono.startsWith("2026-12-05")).length;
  const reczne = zapytania.filter((z) => z.status === "do_recznego_przydzialu").length;
  const doWer = produkty.filter((p) => p.status === "do_weryfikacji").length;
  const bledy = zapytania.filter((z) => {
    const ost = z.dostarczenia[z.dostarczenia.length - 1];
    return ost && ost.status !== "dostarczone";
  }).length;
  const doAkt = instalatorzy.filter((i) => !i.aktywny && !i.wstrzymany).length;
  const cert = instalatorzy.reduce((s, i) => s + wygasa30(i).length, 0);
  const skrotyDemo = [
    { href: "/panel/zapytania?status=do_recznego_przydzialu", e: "Przydziel zapytania ręcznie" },
    { href: "/panel/do-weryfikacji", e: "Zweryfikuj produkty i wymagania kominowe" },
    { href: "/panel/instalatorzy", e: "Aktywuj instalatorów" },
    { href: "/panel/ceny", e: "Import cen z hurtowni" },
    { href: "/panel/schematy", e: "Zatwierdź schematy producentów" },
    { href: "/panel/moduly", e: "Przełączniki modułów" },
  ];
  return (
    <>
      <TytulPanelu tytul="Pulpit nadzoru" opis="Stan serwisu na 5 grudnia 2026 (dane pokazowe)." akcje={<Demo />} />
      <KomunikatDemo />
      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <Kafel etykieta="Zapytania dziś" wartosc={dzis} />
        <Kafel etykieta="Do ręcznego przydziału" wartosc={reczne} opis="Brak instalatora w obszarze" />
        <Kafel etykieta="Do weryfikacji (produkty)" wartosc={doWer} opis="Dane startowe bez parametrów" />
        <Kafel etykieta="Błędy dostarczenia" wartosc={bledy} opis="Ostatnia próba nie zakończona sukcesem" />
        <Kafel etykieta="Instalatorzy do aktywacji" wartosc={doAkt} />
        <Kafel etykieta="Certyfikaty wygasające w 30 dni" wartosc={cert} />
      </div>
      <Sekcja tytul="Ostatnie zapytania">
        <Tabela naglowki={["Numer", "Data", "Status", "Kategoria", "Wycena"]}>
          {zapytania.slice(0, 6).map((z) => (
            <tr key={z.id}>
              <td className="px-4 py-3"><Link className="link" href={`/panel/zapytania/${z.id}`}>{z.numer}</Link></td>
              <td className="px-4 py-3">{dataGodzina(z.utworzono)}</td>
              <td className="px-4 py-3"><OdznakaStatusu status={z.status} /></td>
              <td className="px-4 py-3">{kategoria(z.kategoria)?.nazwa ?? z.kategoria}</td>
              <td className="px-4 py-3">{kwota(z.wycenaBrutto)}</td>
            </tr>
          ))}
        </Tabela>
      </Sekcja>
      <Sekcja tytul="Skróty">
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {skrotyDemo.map((s) => <li key={s.href}><Link href={s.href} className="karta block p-4 font-semibold hover:border-granat/30">{s.e}</Link></li>)}
        </ul>
      </Sekcja>
    </>
  );
}
