import type { Metadata } from "next";
import { Powloka } from "@/components/panel/Powloka";
import { wymagajRoli } from "@/lib/sesja";
import { zapytania } from "@/lib/demo/operacje";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function UkladInstalatora({ children }: { children: React.ReactNode }) {
  const sesja = await wymagajRoli("instalator", "admin");
  const id = sesja.instalatorId ?? "i1";
  const menu = [
    { href: "/instalator", etykieta: "Skrzynka zapytań", licznik: zapytania.filter((z) => z.instalatorId === id && z.status === "przydzielone").length },
    { href: "/instalator/serwis", etykieta: "Przeglądy i serwis" },
    { href: "/instalator/portfel", etykieta: "Portfel i faktury" },
    { href: "/instalator/cennik", etykieta: "Mój cennik prac" },
    { href: "/instalator/obszar", etykieta: "Obszar i kategorie" },
    { href: "/instalator/integracje", etykieta: "Integracje (webhook, CRM, e-mail)" },
    { href: "/instalator/firma", etykieta: "Firma i certyfikaty" },
  ];
  return <Powloka tytul="Panel instalatora" menu={menu} sesja={sesja}>{children}</Powloka>;
}
