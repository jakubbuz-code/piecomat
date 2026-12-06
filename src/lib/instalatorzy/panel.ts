import "server-only";
import { db } from "@/lib/db";
import { zapiszSprawdzony, type PlikSprawdzony } from "@/lib/pliki/serwer";
import { stanCertyfikatu, type DaneObszaru } from "./obszar";

/** Panel instalatora z bazy: firma, obszar, kategorie, wstrzymanie, certyfikaty. Identyfikator firmy zawsze z sesji. */

const log = (akcja: string, id: string, kto: string, zmiany: Record<string, unknown>) =>
  db().logAudytu.create({ data: { akcja, obiekt: "Instalator", obiektId: id, zmiany: { kto, ...zmiany } as object } });

export async function firmaInstalatora(id: string, teraz = new Date()) {
  const f = await db().instalator.findUnique({
    where: { id },
    include: { obszary: true, certyfikaty: { include: { plik: { select: { status: true, nazwa: true } } }, orderBy: { wazneDo: "asc" } } },
  });
  if (!f) return null;
  return { ...f, certyfikaty: f.certyfikaty.map((c) => ({ ...c, ...stanCertyfikatu(c.wazneDo, teraz) })) };
}

/** Liczba certyfikatów wygasłych lub wygasających – do przypomnienia w panelu. */
export async function certyfikatyDoOdnowienia(id: string, teraz = new Date()) {
  const c = await db().certyfikat.findMany({ where: { instalatorId: id }, select: { wazneDo: true } });
  return c.filter((x) => ["wygasa", "wygasl"].includes(stanCertyfikatu(x.wazneDo, teraz).stan)).length;
}

export async function zapiszObszar(id: string, d: DaneObszaru, kto: string) {
  const przed = await db().instalator.findUniqueOrThrow({ where: { id }, select: { kategorie: true, obszary: { select: { wojewodztwoId: true, powiatId: true } } } });
  await db().$transaction([
    db().obszarDzialania.deleteMany({ where: { instalatorId: id } }),
    db().obszarDzialania.createMany({ data: d.obszary.flatMap((o): { instalatorId: string; wojewodztwoId: string; powiatId: string | null }[] => (o.powiaty.length ? o.powiaty.map((p) => ({ instalatorId: id, wojewodztwoId: o.wojewodztwoId, powiatId: p })) : [{ instalatorId: id, wojewodztwoId: o.wojewodztwoId, powiatId: null }])) }),
    db().instalator.update({ where: { id }, data: { kategorie: d.kategorie } }),
    log("instalator.obszar", id, kto, { przed, po: d }),
  ]);
}

export async function ustawWstrzymanie(id: string, wstrzymany: boolean, kto: string) {
  await db().$transaction([
    db().instalator.update({ where: { id }, data: { wstrzymany } }),
    log(wstrzymany ? "instalator.wstrzymanie" : "instalator.wznowienie", id, kto, { wstrzymany }),
  ]);
}

export async function zapiszKontakt(id: string, d: { osobaKontaktowa: string; telefon: string; email: string; adres: string | null }, kto: string) {
  const przed = await db().instalator.findUniqueOrThrow({ where: { id }, select: { osobaKontaktowa: true, telefon: true, email: true, adres: true } });
  await db().$transaction([
    db().instalator.update({ where: { id }, data: d }),
    log("instalator.kontakt", id, kto, { przed, po: d }),
  ]);
}

/** Nowy certyfikat lub polisa OC: plik żółty (do sprawdzenia przez nadzór), data ważności do przypomnień. */
export async function dodajCertyfikat(id: string, d: { rodzaj: "uprawnienie" | "oc"; nazwa: string; wazneDo: Date }, plik: PlikSprawdzony, kto: string) {
  return db().$transaction(async (tx) => {
    const p = await zapiszSprawdzony({ plik, rodzaj: d.rodzaj === "oc" ? "polisa_oc" : "certyfikat", instalatorId: id, tx });
    const c = await tx.certyfikat.create({ data: { instalatorId: id, rodzaj: d.rodzaj, nazwa: d.nazwa, wazneDo: d.wazneDo, plikId: p.id } });
    await tx.logAudytu.create({ data: { akcja: "instalator.certyfikat", obiekt: "Instalator", obiektId: id, zmiany: { kto, certyfikatId: c.id, nazwa: d.nazwa, wazneDo: d.wazneDo.toISOString() } } });
    return c;
  });
}
