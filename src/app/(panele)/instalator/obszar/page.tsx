import { TytulPanelu } from "@/components/panel/Powloka";
import { Demo } from "@/components/ui/Odznaka";
import { FormularzDemo, PrzelacznikDemo } from "@/components/panel/instalator/FormularzDemo";
import { pobierzSesje } from "@/lib/sesja";
import { instalator } from "@/lib/demo/operacje";
import { kategorie } from "@/lib/demo/katalog";

const wojewodztwa = ["dolnośląskie", "kujawsko-pomorskie", "lubelskie", "lubuskie", "łódzkie", "małopolskie", "mazowieckie", "opolskie", "podkarpackie", "podlaskie", "pomorskie", "śląskie", "świętokrzyskie", "warmińsko-mazurskie", "wielkopolskie", "zachodniopomorskie"];

export default async function ObszarDzialania() {
  const sesja = await pobierzSesje();
  const f = instalator(sesja?.instalatorId ?? "i1");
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
          <label className="etykieta mt-3" htmlFor="cena">Cena zapytania</label>
          <input id="cena" className="pole" readOnly value="Ustalana indywidualnie przez Piecomat" />
          <p className="mt-2 text-sm text-pomocniczy">Pola tylko do odczytu. Zmiany zgłoś opiekunowi z Piecomatu. Wartości pokazowe.</p>
        </section>
      </div>
    </>
  );
}
