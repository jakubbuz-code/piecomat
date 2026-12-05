import Link from "next/link";
import { TytulPanelu } from "@/components/panel/Powloka";
import { KomunikatDemo } from "@/components/panel/nadzor/Wspolne";
import { FormularzAkcji } from "@/components/panel/portfel/FormularzAkcji";
import { PolaKampanii } from "@/components/panel/reklamy/PolaKampanii";
import { bazaDostepna } from "@/lib/db";
import { wymagajRoli } from "@/lib/sesja";
import { utworzKampanie } from "../akcje";

export const dynamic = "force-dynamic";

export default async function NowaKampania() {
  await wymagajRoli("nadzor", "admin");
  return (
    <>
      <Link href="/panel/kampanie" className="link mb-3 inline-block text-sm">Kampanie</Link>
      <TytulPanelu tytul="Nowa kampania" opis="Po zapisaniu dodasz kreację (obraz) i zgłosisz kampanię do akceptacji nadzoru." />
      {!bazaDostepna() ? <KomunikatDemo>Kampanie wymagają bazy danych.</KomunikatDemo> : (
        <FormularzAkcji akcja={utworzKampanie} przycisk="Zapisz szkic kampanii" className="karta space-y-4 p-5"><PolaKampanii /></FormularzAkcji>
      )}
    </>
  );
}
