import Link from "next/link";
import { Demo } from "@/components/ui/Odznaka";
import { Kafel, Tabela, TytulPanelu } from "@/components/panel/Powloka";
import { KomunikatDemo, OdznakaStatusu, Sekcja, wygasa30 } from "@/components/panel/nadzor/Wspolne";
import { instalatorzy, zapytania } from "@/lib/demo/operacje";
import { produkty, kategoria } from "@/lib/demo/katalog";
import { dataGodzina, kwota } from "@/lib/format";

export default function Pulpit() {
  const dzis = zapytania.filter((z) => z.utworzono.startsWith("2026-12-05")).length;
  const reczne = zapytania.filter((z) => z.status === "do_recznego_przydzialu").length;
  const doWer = produkty.filter((p) => p.status === "do_weryfikacji").length;
  const bledy = zapytania.filter((z) => {
    const ost = z.dostarczenia[z.dostarczenia.length - 1];
    return ost && ost.status !== "dostarczone";
  }).length;
  const doAkt = instalatorzy.filter((i) => !i.aktywny && !i.wstrzymany).length;
  const cert = instalatorzy.reduce((s, i) => s + wygasa30(i).length, 0);
  const skroty = [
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
          {skroty.map((s) => <li key={s.href}><Link href={s.href} className="karta block p-4 font-semibold hover:border-granat/30">{s.e}</Link></li>)}
        </ul>
      </Sekcja>
    </>
  );
}
