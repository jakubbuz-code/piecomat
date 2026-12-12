import type { Metadata } from "next";
import { Powloka } from "@/components/panel/Powloka";
import { wymagajRoli } from "@/lib/sesja";
import { zapytania } from "@/lib/demo/operacje";
import { stanUmowy } from "@/lib/zgody/umowa";
import { bazaDostepna, db } from "@/lib/db";
import { trybDemo } from "@/lib/demo/tryb";
import { certyfikatyDoOdnowienia } from "@/lib/instalatorzy/panel";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function UkladInstalatora({ children }: { children: React.ReactNode }) {
  const sesja = await wymagajRoli("instalator", "admin");
  const id = sesja.instalatorId ?? "i1";
  const umowa = sesja.uid && sesja.instalatorId ? await stanUmowy(sesja.instalatorId) : null;
  const umowaDoAkceptacji = !!umowa?.aktualna && !umowa.zaakceptowana;
  const doOdnowienia = bazaDostepna() && sesja.uid && sesja.instalatorId ? await certyfikatyDoOdnowienia(sesja.instalatorId).catch(() => 0) : 0;
  // Licznik „do przyjęcia” z bazy; tablice pokazowe tylko w trybie demo bez bazy (AUD-032).
  const doPrzyjecia = bazaDostepna() ? (sesja.instalatorId ? await db().zapytanie.count({ where: { instalatorId: sesja.instalatorId, status: "PRZYDZIELONE" } }).catch(() => 0) : 0)
    : trybDemo() ? zapytania.filter((z) => z.instalatorId === id && z.status === "przydzielone").length : 0;
  const menu = [
    { href: "/instalator", etykieta: "Skrzynka zapytań", licznik: doPrzyjecia },
    { href: "/instalator/serwis", etykieta: "Przeglądy i serwis" },
    { href: "/instalator/portfel", etykieta: "Portfel i faktury" },
    { href: "/instalator/cennik", etykieta: "Mój cennik prac" },
    { href: "/instalator/obszar", etykieta: "Obszar i kategorie" },
    { href: "/instalator/integracje", etykieta: "Integracje (webhook, CRM, e-mail)" },
    { href: "/instalator/firma", etykieta: "Firma i certyfikaty", licznik: doOdnowienia },
    { href: "/instalator/umowa", etykieta: "Umowa z Piecomatem", licznik: umowaDoAkceptacji ? 1 : 0 },
  ];
  return (
    <Powloka tytul="Panel instalatora" menu={menu} sesja={sesja}>
      {umowaDoAkceptacji && <p className="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900" role="status">Nowa wersja umowy z Piecomatem czeka na akceptację. <a className="link" href="/instalator/umowa">Przeczytaj i zaakceptuj</a>.</p>}
      {doOdnowienia > 0 && <p className="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900" role="status">Uprawnienia lub polisa OC wygasają albo wygasły ({doOdnowienia}). <a className="link" href="/instalator/firma">Dodaj aktualny dokument</a>.</p>}
      {children}
    </Powloka>
  );
}
