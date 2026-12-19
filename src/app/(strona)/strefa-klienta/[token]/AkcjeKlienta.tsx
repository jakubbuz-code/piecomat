"use client";

import { useState } from "react";

const akcje = [
  { klucz: "przypomnienia", etykieta: "Wyłącz przypomnienia", komunikat: "Przypomnienia o przeglądach wyłączone" },
  { klucz: "pobierz", etykieta: "Pobierz moje dane", komunikat: "Eksport danych przygotujemy w wersji docelowej" },
  { klucz: "usun", etykieta: "Usuń moje dane", komunikat: "Prośba o usunięcie danych zostanie przyjęta w wersji docelowej" },
];

export function AkcjeKlienta() {
  const [komunikat, setKomunikat] = useState("");
  return (
    <section className="karta p-5">
      <h2 className="text-base">Twoje dane i zgody</h2>
      <div className="mt-3 flex flex-col gap-2">
        {akcje.map((a) => (
          <button key={a.klucz} type="button" className="przycisk-drugi w-full" onClick={() => setKomunikat(`${a.komunikat}. W wersji pokazowej zmiany nie są zapisywane.`)}>{a.etykieta}</button>
        ))}
      </div>
      <p className="mt-3 min-h-5 text-xs text-pomocniczy" role="status">{komunikat}</p>
    </section>
  );
}
