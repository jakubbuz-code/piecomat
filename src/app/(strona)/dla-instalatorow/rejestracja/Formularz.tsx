"use client";

import { useState } from "react";
import Link from "next/link";
import { wojewodztwa } from "@/lib/demo/regiony";
import { kategorie } from "@/lib/demo/katalog";
import { Uwaga } from "@/components/ui/Sekcja";
import { Demo } from "@/components/ui/Odznaka";

function Sekcja({ tytul, children }: { tytul: string; children: React.ReactNode }) {
  return <fieldset className="karta space-y-4 p-5 md:p-6"><legend className="px-1 font-naglowek text-lg font-bold">{tytul}</legend>{children}</fieldset>;
}

export function FormularzRejestracji() {
  const [nip, setNip] = useState("");
  const [komunikatNip, setKomunikatNip] = useState("");
  const [certy, setCerty] = useState<number[]>([1]);
  const [nastepny, setNastepny] = useState(2);
  const [wyslano, setWyslano] = useState(false);
  const [blad, setBlad] = useState("");

  function sprawdzNip() {
    const c = nip.replace(/\D/g, "");
    setKomunikatNip(c.length === 10 ? "Wersja pokazowa: weryfikacja przez oficjalne API białej listy VAT będzie dostępna w fazie B." : "NIP musi mieć 10 cyfr.");
  }

  function wyslij(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (f.getAll("wojewodztwo").length === 0) { setBlad("Wybierz co najmniej jedno województwo."); return; }
    if (f.getAll("kategoria").length === 0) { setBlad("Wybierz co najmniej jedną kategorię urządzeń."); return; }
    setBlad("");
    setWyslano(true);
  }

  if (wyslano) {
    return (
      <div className="karta p-6" role="status">
        <h2 className="text-xl">Zgłoszenie przyjęte <Demo /></h2>
        <p className="mt-2 text-pomocniczy">Konto aktywuje nadzór po weryfikacji firmy, uprawnień i ubezpieczenia. Damy znać e-mailem.</p>
        <p className="mt-3 text-sm text-pomocniczy">Wersja pokazowa: dane i pliki nie zostały zapisane.</p>
        <Link href="/dla-instalatorow" className="przycisk-drugi mt-4">Wróć do strony dla instalatorów</Link>
      </div>
    );
  }

  return (
    <form onSubmit={wyslij} className="space-y-5">
      <Sekcja tytul="Firma">
        <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <div>
            <label htmlFor="nip" className="etykieta">NIP</label>
            <input id="nip" name="nip" className="pole" inputMode="numeric" value={nip} onChange={(e) => setNip(e.target.value)} required />
          </div>
          <button type="button" onClick={sprawdzNip} className="przycisk-drugi">Sprawdź w białej liście VAT</button>
        </div>
        {komunikatNip && <p className="text-sm text-pomocniczy" role="status">{komunikatNip}</p>}
        <div><label htmlFor="firma" className="etykieta">Nazwa firmy</label><input id="firma" name="firma" className="pole" autoComplete="organization" required /></div>
        <div><label htmlFor="adres" className="etykieta">Adres siedziby</label><input id="adres" name="adres" className="pole" autoComplete="street-address" required /></div>
      </Sekcja>

      <Sekcja tytul="Obszar działania">
        <div>
          <p className="etykieta">Województwa</p>
          <div className="grid gap-1 sm:grid-cols-2">
            {wojewodztwa.map((w) => (
              <label key={w.id} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm"><input type="checkbox" name="wojewodztwo" value={w.nazwa} className="h-5 w-5 accent-zar" />{w.nazwa}</label>
            ))}
          </div>
        </div>
        <div>
          <label htmlFor="powiaty" className="etykieta">Powiaty (opcjonalnie)</label>
          <input id="powiaty" name="powiaty" className="pole" placeholder="np. wielicki, nowotarski" />
          <p className="mt-1 text-xs text-pomocniczy">Wpisz powiaty po przecinku. Puste pole oznacza całe wybrane województwa.</p>
        </div>
      </Sekcja>

      <Sekcja tytul="Kategorie urządzeń">
        <div className="grid gap-1 sm:grid-cols-2">
          {kategorie.map((k) => (
            <label key={k.slug} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm"><input type="checkbox" name="kategoria" value={k.slug} className="h-5 w-5 accent-zar" />{k.nazwa}</label>
          ))}
        </div>
      </Sekcja>

      <Sekcja tytul="Uprawnienia i certyfikaty">
        <p className="text-sm text-pomocniczy">Na przykład F-gaz i autoryzacje producentów. Przypomnimy o wygasaniu ważności.</p>
        {certy.map((id, i) => (
          <div key={id} className="grid gap-3 rounded-2xl border border-ramka p-4 sm:grid-cols-2">
            <div><label htmlFor={`cert-n-${id}`} className="etykieta">Nazwa uprawnienia</label><input id={`cert-n-${id}`} name="certNazwa" className="pole" /></div>
            <div><label htmlFor={`cert-d-${id}`} className="etykieta">Ważne do</label><input id={`cert-d-${id}`} name="certData" type="date" className="pole" /></div>
            <div className="sm:col-span-2"><label htmlFor={`cert-p-${id}`} className="etykieta">Plik (PDF, JPG lub PNG)</label><input id={`cert-p-${id}`} name="certPlik" type="file" accept="application/pdf,image/jpeg,image/png" className="pole py-2.5" /></div>
            {certy.length > 1 && <button type="button" className="text-left text-sm font-semibold text-zar underline-offset-4 hover:underline sm:col-span-2" onClick={() => setCerty((s) => s.filter((x) => x !== id))}>Usuń pozycję {i + 1}</button>}
          </div>
        ))}
        <button type="button" className="przycisk-drugi" onClick={() => { setCerty((s) => [...s, nastepny]); setNastepny((n) => n + 1); }}>Dodaj kolejne uprawnienie</button>
      </Sekcja>

      <Sekcja tytul="Ubezpieczenie OC">
        <div className="grid gap-3 sm:grid-cols-2">
          <div><label htmlFor="oc-plik" className="etykieta">Polisa OC (plik)</label><input id="oc-plik" name="ocPlik" type="file" accept="application/pdf,image/jpeg,image/png" className="pole py-2.5" required /></div>
          <div><label htmlFor="oc-data" className="etykieta">Ważna do</label><input id="oc-data" name="ocData" type="date" className="pole" required /></div>
        </div>
      </Sekcja>

      <Sekcja tytul="Osoba kontaktowa">
        <div className="grid gap-3 sm:grid-cols-2">
          <div><label htmlFor="osoba" className="etykieta">Imię i nazwisko</label><input id="osoba" name="osoba" className="pole" autoComplete="name" required /></div>
          <div><label htmlFor="tel" className="etykieta">Telefon</label><input id="tel" name="telefon" type="tel" className="pole" autoComplete="tel" required /></div>
          <div className="sm:col-span-2"><label htmlFor="mail" className="etykieta">E-mail</label><input id="mail" name="email" type="email" className="pole" autoComplete="email" required /></div>
        </div>
      </Sekcja>

      <Sekcja tytul="Odbiór zapytań">
        <div>
          <label htmlFor="odbior" className="etykieta">Sposób odbioru</label>
          <select id="odbior" name="odbior" className="pole" defaultValue="email">
            <option value="email">E-mail</option>
            <option value="webhook">Webhook do mojej strony lub systemu</option>
            <option value="crm">CRM</option>
          </select>
          <p className="mt-1 text-xs text-pomocniczy">Szczegóły integracji (adres, klucz, test połączenia) ustawisz w panelu po aktywacji konta.</p>
        </div>
      </Sekcja>

      <Sekcja tytul="Umowa">
        <label htmlFor="umowa" className="flex cursor-pointer items-start gap-3 text-sm">
          <input id="umowa" name="umowa" type="checkbox" defaultChecked={false} required className="mt-0.5 h-5 w-5 shrink-0 accent-zar" />
          <span>Akceptuję umowę z Piecomatem. <Link href="/regulamin" className="link">Treść umowy</Link> (wgrywana przez administratora, wersjonowana, z logiem akceptacji).</span>
        </label>
      </Sekcja>

      {blad && <p className="text-sm font-semibold text-red-700" role="alert">{blad}</p>}
      <button type="submit" className="przycisk w-full">Wyślij zgłoszenie</button>
      <Uwaga>Konto aktywuje nadzór po weryfikacji. Wersja pokazowa: dane nie są zapisywane.</Uwaga>
    </form>
  );
}
