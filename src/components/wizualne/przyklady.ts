/**
 * Przykładowe (DEMO) dane do podglądu komponentów wizualnych i testów. Wartości fikcyjne – nie używać jako danych produktów.
 */
import type { PasmoMocyProps } from "./PasmoMocy";
import type { TabliczkaZnamionowaProps } from "./TabliczkaZnamionowa";

export const przykladPasmaMocy: Pick<PasmoMocyProps, "zapotrzebowanie" | "modele"> = {
  zapotrzebowanie: { min: 9.6, max: 12, wartosc: 10.8 },
  modele: [
    { id: "d1", nazwa: "DemoTherm Air 12", technologia: "pompa", mocMin: 3.2, mocMax: 12.5, demo: true, podpis: "monoblok" },
    { id: "d2", nazwa: "DemoTherm Air 8", technologia: "pompa", mocMin: 2.5, mocMax: 8, demo: true },
    { id: "d3", nazwa: "DemoTherm Pellet 20", technologia: "pellet", mocMin: 6, mocMax: 20, demo: true },
    { id: "d4", nazwa: "DemoTherm Gaz 24", technologia: "gaz", mocMin: 13, mocMax: 24, demo: true },
    { id: "d5", nazwa: "DemoTherm Drewno 18", technologia: "drewno", mocMin: null, mocMax: 18, demo: true },
    { id: "d6", nazwa: "DemoTherm Air 10", technologia: "pompa", mocMin: null, mocMax: null, demo: true },
  ],
};

export const przykladTabliczki: TabliczkaZnamionowaProps = {
  rodzaj: "dom",
  tytul: "Karta domu",
  numer: "PCM-DEMO-0001",
  data: "2026-12-11",
  demo: true,
  glowna: { etykieta: "Moc do ogrzania domu", wartosc: 10.8, jednostka: "kW", szacunek: true, zakres: { min: 9.6, max: 12 } },
  wiersze: [
    { parametr: "Powierzchnia", wartosc: 140, jednostka: "m²" },
    { parametr: "Rok budowy", wartosc: "1985", jednostka: null },
    { parametr: "Ocieplenie", wartosc: "częściowe" },
    { parametr: "Ciepła woda", wartosc: "4 osoby" },
    { parametr: "Temperatura projektowa", wartosc: null, jednostka: "°C" },
  ],
  stopka: "Szacunek na podstawie odpowiedzi. Dokładną moc potwierdza instalator.",
};
