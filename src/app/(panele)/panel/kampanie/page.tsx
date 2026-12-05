import { Demo, Odznaka } from "@/components/ui/Odznaka";
import { Tabela, TytulPanelu } from "@/components/panel/Powloka";
import { KomunikatDemo, PrzyciskDemo, Sekcja } from "@/components/panel/nadzor/Wspolne";

const sloty = [
  { id: "strona-glowna-pas", opis: "Pas na stronie głównej", rozmiar: "do ustalenia" },
  { id: "kategoria-baner", opis: "Baner w kategorii", rozmiar: "do ustalenia" },
  { id: "wynik-partner", opis: "Partner w wyniku doboru", rozmiar: "do ustalenia" },
  { id: "poradnik-wyroznienie", opis: "Wyróżnienie w poradniku", rozmiar: "do ustalenia" },
  { id: "email-sekcja", opis: "Sekcja w e-mailu", rozmiar: "do ustalenia" },
  { id: "pdf-sekcja", opis: "Sekcja w PDF", rozmiar: "do ustalenia" },
];
const kampanie = [
  { n: "Kampania pokazowa 1 (demo)", slot: "strona-glowna-pas", status: "oczekuje na akceptację" },
  { n: "Kampania pokazowa 2 (demo)", slot: "wynik-partner", status: "szkic" },
];
const partnerzy = [{ n: "Partner finansowania (mock)", rodzaj: "finansowanie" }, { n: "Partner ofert dodatkowych (mock)", rodzaj: "oferty dodatkowe" }];

export default function Kampanie() {
  return (
    <>
      <TytulPanelu tytul="Kampanie i partnerzy" opis="Moduł reklam (15g) jest wyłączony – ekran służy do przygotowania slotów." akcje={<Demo />} />
      <KomunikatDemo />
      <Sekcja tytul="Sloty reklamowe">
        <Tabela naglowki={["Slot", "Opis", "Rozmiar"]}>
          {sloty.map((s) => <tr key={s.id}><td className="px-4 py-3 font-mono text-xs">{s.id}</td><td className="px-4 py-3">{s.opis}</td><td className="px-4 py-3 text-pomocniczy">{s.rozmiar}</td></tr>)}
        </Tabela>
      </Sekcja>
      <Sekcja tytul="Kampanie" opis="Reklama trafia na stronę dopiero po akceptacji nadzoru i musi być oznaczona jako reklama.">
        <Tabela naglowki={["Kampania", "Slot", "Status", ""]}>
          {kampanie.map((k) => (
            <tr key={k.n}><td className="px-4 py-3">{k.n}</td><td className="px-4 py-3 font-mono text-xs">{k.slot}</td><td className="px-4 py-3"><Odznaka rodzaj="weryfikacja">{k.status}</Odznaka></td>
              <td className="px-4 py-3"><div className="flex gap-2"><PrzyciskDemo>Akceptuj</PrzyciskDemo><PrzyciskDemo drugi>Odrzuć</PrzyciskDemo></div></td></tr>
          ))}
        </Tabela>
      </Sekcja>
      <Sekcja tytul="Partnerzy ofert dodatkowych i finansowania">
        <ul className="grid gap-3 sm:grid-cols-2">
          {partnerzy.map((p) => <li key={p.n} className="karta flex items-center justify-between p-4"><span><span className="font-semibold">{p.n}</span><span className="block text-xs text-pomocniczy">{p.rodzaj}</span></span><Demo /></li>)}
        </ul>
      </Sekcja>
    </>
  );
}
