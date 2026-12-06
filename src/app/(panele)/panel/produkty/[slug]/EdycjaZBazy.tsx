import Link from "next/link";
import { db } from "@/lib/db";
import { kluczeKominowe } from "@/lib/demo/katalog";
import { pobierzSesje } from "@/lib/sesja";
import { dataGodzina, kwota } from "@/lib/format";
import { TytulPanelu } from "@/components/panel/Powloka";
import { Demo, DoWeryfikacji } from "@/components/ui/Odznaka";
import { FormularzProduktu } from "./FormularzProduktu";
import { CenyProduktu } from "./CenyProduktu";
import { DokumentyIGrafiki } from "./DokumentyIGrafiki";

const s = (v: unknown) => (v == null ? "" : String(v));

export async function EdycjaZBazy({ slug }: { slug: string }) {
  const p = await db().produkt.findUnique({
    where: { slug },
    include: { producent: true, kategoria: { include: { atrybuty: true } }, wymaganiaKominowe: true, ceny: { orderBy: { obowiazujeOd: "desc" } } },
  });
  if (!p) return null;
  const sesja = await pobierzSesje();
  const log = await db().logAudytu.findMany({ where: { obiekt: "Produkt", obiektId: p.id }, orderBy: { kiedy: "desc" }, take: 10 });
  const atr = (p.atrybuty ?? {}) as Record<string, unknown>;
  // Formularz edytuje tylko cenę z panelu (źródło 2); ceny z hurtowni są w sekcji „Ceny i historia”.
  const reczne = p.ceny.filter((c) => !c.hurtowniaId);
  const etykietaK = (k: string) => kluczeKominowe.find((x) => x.klucz === k)?.etykieta ?? k;
  return (
    <>
      <Link href="/panel/produkty" className="link text-sm">← Produkty</Link>
      <div className="mt-3">
        <TytulPanelu tytul={`${p.producent.nazwa} ${p.model}`} opis={`${p.kategoria.nazwa} · zapis do bazy danych`} akcje={<div className="flex gap-2">{p.status === "DO_WERYFIKACJI" && <DoWeryfikacji />}{p.demo && <Demo />}</div>} />
      </div>
      <FormularzProduktu d={{
        slug,
        status: p.status,
        zweryfikowal: p.zweryfikowal,
        mozeZatwierdzac: sesja?.rola === "nadzor" || sesja?.rola === "admin",
        wartosci: {
          klasa: s(p.klasa), moc: s(p.mocNominalnaKw), mocMin: s(p.mocMinKw), mocMax: s(p.mocMaxKw), gwarancja: s(p.gwarancjaLata),
          wymaganiaGwarancji: s(p.wymaganiaGwarancji), listaZum: p.listaZum, ekoprojekt: p.ekoprojekt, wymaga3Faz: p.wymaga3Faz,
          opis: s(p.opis), zalety: p.zalety.join("\n"), wady: p.wady.join("\n"), sourceUrl: s(p.sourceUrl),
          cena: s(reczne[0]?.sprzedazBrutto), zrodloCeny: s(reczne[0]?.zrodlo),
        },
        atrybuty: p.kategoria.atrybuty.map((a) => ({ klucz: a.klucz, etykieta: `${a.etykieta}${a.jednostka ? ` (${a.jednostka})` : ""}`, wartosc: s(atr[a.klucz]) })),
        wymogi: p.wymaganiaKominowe.map((w) => ({
          id: w.id, klucz: w.klucz, etykieta: etykietaK(w.klucz), wartosc: s(w.wartosc), poziom: w.poziom, sourceUrl: s(w.sourceUrl),
          strona: s(w.stronaDokumentu), data: w.dataZrodla ? w.dataZrodla.toISOString().slice(0, 10) : "", status: w.status,
        })),
        historiaCen: reczne.map((c) => ({ kwota: kwota(c.sprzedazBrutto?.toNumber() ?? null), zrodlo: c.zrodlo, od: dataGodzina(c.obowiazujeOd) })),
        log: log.map((l) => ({ akcja: l.akcja, kto: s((l.zmiany as { kto?: string } | null)?.kto), kiedy: dataGodzina(l.kiedy) })),
      }} />
      <CenyProduktu produktId={p.id} slug={slug} ean={p.ean} kodProducenta={p.kodProducenta} />
      <DokumentyIGrafiki produktId={p.id} />
    </>
  );
}
