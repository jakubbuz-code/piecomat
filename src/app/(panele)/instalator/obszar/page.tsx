import { TytulPanelu } from "@/components/panel/Powloka";
import { Demo, DoWeryfikacji, Odznaka } from "@/components/ui/Odznaka";
import { FormularzAkcji } from "@/components/panel/FormularzAkcji";
import { bazaDostepna, db } from "@/lib/db";
import { przelaczWstrzymanie, zapiszMojObszar } from "./akcje";
import { FormularzDemo, PrzelacznikDemo } from "@/components/panel/instalator/FormularzDemo";
import { pobierzSesje } from "@/lib/sesja";
import { instalator } from "@/lib/demo/operacje";
import { kategorie } from "@/lib/demo/katalog";

const wojewodztwa = ["dolnośląskie", "kujawsko-pomorskie", "lubelskie", "lubuskie", "łódzkie", "małopolskie", "mazowieckie", "opolskie", "podkarpackie", "podlaskie", "pomorskie", "śląskie", "świętokrzyskie", "warmińsko-mazurskie", "wielkopolskie", "zachodniopomorskie"];

export const dynamic = "force-dynamic";

export default async function ObszarDzialania() {
  const sesja = await pobierzSesje();
  if (bazaDostepna() && sesja?.instalatorId && sesja.uid) return <ObszarZBazy id={sesja.instalatorId} />;
  return <ObszarDemo instalatorId={sesja?.instalatorId} />;
}

async function ObszarZBazy({ id }: { id: string }) {
  const [f, woj, kat] = await Promise.all([
    db().instalator.findUnique({ where: { id }, select: { kategorie: true, wstrzymany: true, aktywny: true, obszary: true } }),
    db().wojewodztwo.findMany({ orderBy: { nazwa: "asc" } }),
    db().kategoria.findMany({ orderBy: [{ kolejnosc: "asc" }, { nazwa: "asc" }], select: { slug: true, nazwa: true } }),
  ]);
  if (!f) return <p>Brak danych firmy.</p>;
  const wybrane = new Map<string, string[]>();
  for (const o of f.obszary) { const l = wybrane.get(o.wojewodztwoId) ?? []; if (o.powiatId) l.push(o.powiatId); wybrane.set(o.wojewodztwoId, l); }
  return (
    <>
      <TytulPanelu tytul="Obszar i kategorie" opis="Gdzie działasz i jakie urządzenia obsługujesz. Rekomendację dla powiatu ustala nadzór z uwzględnieniem tych danych." />
      <div className="grid gap-6 lg:grid-cols-2">
        <FormularzAkcji akcja={zapiszMojObszar} przycisk="Zapisz obszar i kategorie" className="space-y-6 lg:col-span-2">
          <div className="grid gap-6 lg:grid-cols-2">
            <fieldset className="karta p-5">
              <legend className="px-1 text-lg font-bold">Województwa i powiaty</legend>
              <p className="text-sm text-pomocniczy">Puste pole powiatów = całe województwo. Powiaty oddziel przecinkami.</p>
              <div className="mt-3 space-y-3">
                {woj.map((w) => (
                  <div key={w.id}>
                    <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="wojewodztwo" value={w.id} defaultChecked={wybrane.has(w.id)} className="h-4 w-4 accent-[var(--color-zar)]" /> {w.nazwa}</label>
                    <input name={`powiaty_${w.id}`} aria-label={`Powiaty – ${w.nazwa}`} className="pole mt-1" placeholder="np. wielicki, krakowski" defaultValue={(wybrane.get(w.id) ?? []).join(", ")} />
                  </div>
                ))}
              </div>
            </fieldset>
            <fieldset className="karta p-5">
              <legend className="px-1 text-lg font-bold">Kategorie urządzeń</legend>
              <div className="mt-2 space-y-2">
                {kat.map((k) => (
                  <label key={k.slug} className="flex items-center gap-2 text-sm"><input type="checkbox" name="kategoria" value={k.slug} defaultChecked={f.kategorie.includes(k.slug)} className="h-4 w-4 accent-[var(--color-zar)]" /> {k.nazwa}</label>
                ))}
              </div>
            </fieldset>
          </div>
        </FormularzAkcji>

        <section className="karta p-5">
          <h2 className="mb-3 text-lg">Przyjmowanie zapytań</h2>
          <p className="text-sm">Stan: {f.wstrzymany ? <Odznaka rodzaj="weryfikacja">wstrzymane</Odznaka> : <Odznaka rodzaj="ok">przyjmujesz zapytania</Odznaka>}</p>
          <FormularzAkcji akcja={przelaczWstrzymanie} przycisk={f.wstrzymany ? "Wznów przyjmowanie zapytań" : "Wstrzymaj przyjmowanie nowych zapytań"} drugi className="mt-3 space-y-3">
            <input type="hidden" name="wstrzymany" value={f.wstrzymany ? "nie" : "tak"} />
            <p className="text-sm text-pomocniczy">Gdy wstrzymane, nie otrzymasz nowych zapytań do czasu wznowienia. Zapytania już przekazane pozostają w skrzynce.</p>
          </FormularzAkcji>
        </section>

        <section className="karta p-5">
          <h2 className="mb-3 text-lg">Warunki ustawiane przez Piecomat</h2>
          <p className="text-sm">Typ zapytań i cena za umówione spotkanie: <DoWeryfikacji /></p>
          <p className="mt-2 text-sm text-pomocniczy">Ustala nadzór Piecomatu. Zmiany zgłoś opiekunowi.</p>
        </section>
      </div>
    </>
  );
}

async function ObszarDemo({ instalatorId }: { instalatorId?: string }) {
  const f = instalator(instalatorId ?? "i1");
  if (!f) return <p>Brak danych firmy.</p>;
  return (
    <>
      <TytulPanelu tytul="Obszar i kategorie" opis="Gdzie działasz i jakie urządzenia obsługujesz." akcje={<Demo />} />
      <div className="grid gap-6 lg:grid-cols-2">
        <FormularzDemo przycisk="Zapisz obszar i kategorie" className="space-y-6 lg:col-span-2">
          <div className="grid gap-6 lg:grid-cols-2">
            <fieldset className="karta p-5">
              <legend className="px-1 text-lg font-bold">Województwa</legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {wojewodztwa.map((w) => (
                  <label key={w} className="flex items-center gap-2 text-sm"><input type="checkbox" defaultChecked={f.wojewodztwa.includes(w)} className="h-4 w-4 accent-[var(--color-zar)]" /> {w}</label>
                ))}
              </div>
              <p className="etykieta mt-4">Powiaty</p>
              <p className="rounded-xl bg-popiol px-3 py-2 text-sm">{f.powiaty.length ? f.powiaty.join(", ") : "Brak wybranych powiatów (cały zakres województwa)."}</p>
              <label className="etykieta mt-3" htmlFor="powiat-nowy">Dodaj powiat</label>
              <input id="powiat-nowy" className="pole" placeholder="np. wielicki" />
            </fieldset>
            <fieldset className="karta p-5">
              <legend className="px-1 text-lg font-bold">Kategorie urządzeń</legend>
              <div className="mt-2 space-y-2">
                {kategorie.map((k) => (
                  <label key={k.slug} className="flex items-center gap-2 text-sm"><input type="checkbox" defaultChecked={f.kategorie.includes(k.slug)} className="h-4 w-4 accent-[var(--color-zar)]" /> {k.nazwa}</label>
                ))}
              </div>
            </fieldset>
          </div>
        </FormularzDemo>

        <section className="karta p-5">
          <h2 className="mb-3 text-lg">Przyjmowanie zapytań</h2>
          <PrzelacznikDemo etykieta="Wstrzymaj przyjmowanie nowych zapytań" domyslnie={f.wstrzymany} opis="Gdy włączone, nie otrzymasz nowych zapytań do czasu wznowienia." />
        </section>

        <section className="karta p-5">
          <h2 className="mb-3 text-lg">Warunki ustawiane przez Piecomat</h2>
          <label className="etykieta" htmlFor="typ">Typ zapytań</label>
          <input id="typ" className="pole" readOnly value="Wyłączne" />
          <label className="etykieta mt-3" htmlFor="cena">Cena za umówione spotkanie</label>
          <input id="cena" className="pole" readOnly value="Ustalana indywidualnie przez Piecomat" />
          <p className="mt-2 text-sm text-pomocniczy">Pola tylko do odczytu. Zmiany zgłoś opiekunowi z Piecomatu. Wartości pokazowe.</p>
        </section>
      </div>
    </>
  );
}
