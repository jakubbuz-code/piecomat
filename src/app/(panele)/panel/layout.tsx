import type { Metadata } from "next";
import { Powloka } from "@/components/panel/Powloka";
import { wymagajRoli } from "@/lib/sesja";
import { zapytania } from "@/lib/demo/operacje";
import { produkty } from "@/lib/demo/katalog";
import { bazaDostepna, db } from "@/lib/db";
import { trybDemo } from "@/lib/demo/tryb";
import { listaDoWeryfikacji, sumaBrakow } from "@/lib/doWeryfikacji/serwer";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function UkladNadzoru({ children }: { children: React.ReactNode }) {
  const sesja = await wymagajRoli("admin", "nadzor");
  // Licznik braków z bazy; błąd odczytu nie blokuje panelu (licznik znika).
  const doWeryfikacji = bazaDostepna() ? await listaDoWeryfikacji().then(sumaBrakow).catch(() => undefined) : trybDemo() ? produkty.filter((p) => p.status === "do_weryfikacji").length : undefined;
  // Kolejka ręczna z bazy; tablice pokazowe tylko w trybie demo bez bazy (AUD-032).
  const doPrzydzialu = bazaDostepna() ? await db().zapytanie.count({ where: { status: "DO_RECZNEGO_PRZYDZIALU" } }).catch(() => undefined)
    : trybDemo() ? zapytania.filter((z) => z.status === "do_recznego_przydzialu").length : undefined;
  const menu = [
    { href: "/panel", etykieta: "Pulpit" },
    { href: "/panel/zapytania", etykieta: "Zapytania i dostarczenia", licznik: doPrzydzialu },
    { href: "/panel/do-weryfikacji", etykieta: "Do weryfikacji", licznik: doWeryfikacji },
    { href: "/panel/produkty", etykieta: "Produkty" },
    { href: "/panel/kategorie", etykieta: "Kategorie i atrybuty" },
    { href: "/panel/schematy", etykieta: "Schematy producentów" },
    { href: "/panel/producenci", etykieta: "Producenci i licencje" },
    { href: "/panel/ceny", etykieta: "Ceny i import" },
    { href: "/panel/ceny/marze", etykieta: "Marże i VAT" },
    { href: "/panel/gdzie-kupic", etykieta: "Gdzie kupić (sklepy, kliknięcia)" },
    { href: "/panel/sprzedaz", etykieta: "Sprzedaż i płatności" },
    { href: "/panel/zamowienia", etykieta: "Zamówienia do hurtowni" },
    { href: "/panel/cenniki", etykieta: "Cenniki prac (regionalne)" },
    { href: "/panel/cenniki/odchylenia", etykieta: "Odchylenia stawek instalatorów" },
    { href: "/panel/wspolczynniki", etykieta: "Współczynniki obliczeń" },
    { href: "/panel/dotacje", etykieta: "Dotacje (Czyste Powietrze)" },
    { href: "/panel/przepisy", etykieta: "Przepisy antysmogowe" },
    { href: "/panel/instalatorzy", etykieta: "Instalatorzy" },
    { href: "/panel/przydzialy", etykieta: "Przydziały" },
    { href: "/panel/regiony", etykieta: "Kody pocztowe i regiony" },
    { href: "/panel/zgloszenia", etykieta: "Zgłoszenia niepoprawnych" },
    { href: "/panel/portfel", etykieta: "Portfele i faktury (KSeF)" },
    { href: "/panel/crm", etykieta: "Łączniki CRM" },
    { href: "/panel/emaile", etykieta: "Skrzynka e-mail (atrapa)" },
    { href: "/panel/moduly", etykieta: "Moduły i przełączniki" },
    { href: "/panel/wnioski", etykieta: "Wnioski o dotację" },
    { href: "/panel/przeglady", etykieta: "Przeglądy i serwis" },
    { href: "/panel/opinie", etykieta: "Opinie (moderacja)" },
    { href: "/panel/finansowanie", etykieta: "Finansowanie" },
    { href: "/panel/rodo", etykieta: "RODO" },
    { href: "/panel/tresci-prawne", etykieta: "Treści zgód i umowa" },
    { href: "/panel/centralka", etykieta: "Centralka (połączenia)" },
    { href: "/panel/kampanie", etykieta: "Kampanie reklamowe" },
    { href: "/panel/oferty", etykieta: "Oferty dodatkowe" },
    { href: "/panel/raporty", etykieta: "Raporty" },
    ...(sesja.rola === "admin" ? [{ href: "/panel/system", etykieta: "System i monitoring" }] : []),
  ];
  return <Powloka tytul="Panel nadzoru" menu={menu} sesja={sesja}>{children}</Powloka>;
}
