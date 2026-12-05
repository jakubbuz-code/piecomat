import { TytulPanelu } from "@/components/panel/Powloka";
import { ListaSerwisu } from "@/components/panel/ListaSerwisu";
import { bazaDostepna, db } from "@/lib/db";
import { wymagajRoli } from "@/lib/sesja";
import { akcjaSerwis } from "../zapytania/[id]/akcjeObslugi";

export const dynamic = "force-dynamic";

export default async function Serwis() {
  const s = await wymagajRoli("instalator", "admin");
  if (!bazaDostepna() || !s.instalatorId) return <><TytulPanelu tytul="Przeglądy i serwis" /><p className="karta p-6 text-pomocniczy">Brak połączenia z bazą danych albo konto bez firmy.</p></>;
  const lista = await db().zapytanieSerwisowe.findMany({
    where: { instalatorId: s.instalatorId }, orderBy: [{ status: "asc" }, { terminPrzegladu: "asc" }], take: 200,
    include: { instalacja: { select: { urzadzenie: true, zapytanie: { select: { numer: true, imie: true, telefon: true, zanonimizowano: true } } } } },
  });
  return (
    <>
      <TytulPanelu tytul="Przeglądy i serwis" opis="Klienci, którzy potwierdzili chęć umówienia przeglądu. Umów termin i oznacz przegląd jako wykonany – kolejny termin liczy się od tej daty." />
      <ListaSerwisu lista={lista} akcja={(id) => akcjaSerwis.bind(null, id)} linkZapytania={(n) => `/instalator/zapytania/${n}`} />
    </>
  );
}
