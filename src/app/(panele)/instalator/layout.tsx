import type { Metadata } from "next";
import { Powloka } from "@/components/panel/Powloka";
import { wymagajRoli } from "@/lib/sesja";
import { zapytania } from "@/lib/demo/operacje";
import { stanUmowy } from "@/lib/zgody/umowa";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function UkladInstalatora({ children }: { children: React.ReactNode }) {
  const sesja = await wymagajRoli("instalator", "admin");
  const id = sesja.instalatorId ?? "i1";
  const umowa = sesja.uid && sesja.instalatorId ? await stanUmowy(sesja.instalatorId) : null;
  const umowaDoAkceptacji = !!umowa?.aktualna && !umowa.zaakceptowana;
  const menu = [
    { href: "/instalator", etykieta: "Skrzynka zapytań", licznik: zapytania.filter((z) => z.instalatorId === id && z.status === "przydzielone").length },
    { href: "/instalator/serwis", etykieta: "Przeglądy i serwis" },
    { href: "/instalator/portfel", etykieta: "Portfel i faktury" },
    { href: "/instalator/cennik", etykieta: "Mój cennik prac" },
    { href: "/instalator/obszar", etykieta: "Obszar i kategorie" },
    { href: "/instalator/integracje", etykieta: "Integracje (webhook, CRM, e-mail)" },
    { href: "/instalator/firma", etykieta: "Firma i certyfikaty" },
    { href: "/instalator/umowa", etykieta: "Umowa z Piecomatem", licznik: umowaDoAkceptacji ? 1 : 0 },
  ];
  return (
    <Powloka tytul="Panel instalatora" menu={menu} sesja={sesja}>
      {umowaDoAkceptacji && <p className="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900" role="status">Nowa wersja umowy z Piecomatem czeka na akceptację. <a className="link" href="/instalator/umowa">Przeczytaj i zaakceptuj</a>.</p>}
      {children}
    </Powloka>
  );
}
