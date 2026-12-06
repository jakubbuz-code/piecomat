import { describe, expect, it } from "vitest";
import { horyzontZ, obliczPorownanie, sprawnoscZAtrybutu } from "./obliczenia";

const ceny = { prad: 1, pellet: 0.5, drewno: null, gaz: 0.4, wegiel: 0.3, olej: null };
const technologie = [
  { klucz: "pompa" as const, nosnik: "prad" as const, zakup: 40000, sprawnosc: 4 },
  { klucz: "pellet" as const, nosnik: "pellet" as const, zakup: 30000, sprawnosc: 0.9 },
  { klucz: "drewno" as const, nosnik: "drewno" as const, zakup: 25000, sprawnosc: 0.85 },
  { klucz: "gaz" as const, nosnik: "gaz" as const, zakup: null, sprawnosc: 0.95 },
];

describe("porównanie źródeł ciepła", () => {
  it("koszt roczny = energia × cena ÷ sprawność; brak ceny = do weryfikacji", () => {
    const w = obliczPorownanie({ technologie, energiaCieplaKWh: 18000, ceny, horyzont: 10, obecne: { energiaPaliwaKWh: null, nosnik: null } });
    expect(w.technologie[0].rocznyKoszt).toBe(4500);
    expect(w.technologie[1].rocznyKoszt).toBeCloseTo(10000);
    expect(w.technologie[2].rocznyKoszt).toBeNull();
    expect(w.technologie[0].kosztLaczny).toBe(40000 + 45000);
    expect(w.technologie[3].kosztLaczny).toBeNull(); // bez ceny zakupu
  });
  it("wykres: tylko pełne dane, bez linii od zera", () => {
    const w = obliczPorownanie({ technologie, energiaCieplaKWh: 18000, ceny, horyzont: 2, obecne: { energiaPaliwaKWh: null, nosnik: null } });
    expect(w.wykres).toHaveLength(3);
    expect(w.wykres[0]).toMatchObject({ rok: 0, pompa: 40000, gaz: null, drewno: null });
    expect(w.wykres[2].pompa).toBe(49000);
  });
  it("brak energii (moc do weryfikacji) = wszystkie koszty null", () => {
    const w = obliczPorownanie({ technologie, energiaCieplaKWh: null, ceny, horyzont: 5, obecne: { energiaPaliwaKWh: null, nosnik: null } });
    expect(w.technologie.every((t) => t.rocznyKoszt === null)).toBe(true);
  });
  it("okres zwrotu względem obecnego paliwa", () => {
    const w = obliczPorownanie({ technologie, energiaCieplaKWh: 18000, ceny, horyzont: 10, obecne: { energiaPaliwaKWh: 50000, nosnik: "wegiel" } });
    expect(w.obecnyRoczny).toBe(15000);
    expect(w.technologie[0].okresZwrotuLat).toBeCloseTo(40000 / 10500);
    expect(w.technologie[1].zwrotOpis).toBe("6 lat");
    const bezCeny = obliczPorownanie({ technologie, energiaCieplaKWh: 18000, ceny, horyzont: 10, obecne: { energiaPaliwaKWh: 50000, nosnik: "olej" } });
    expect(bezCeny.obecnyRoczny).toBeNull();
  });
  it("horyzont: parametr klienta 1–30, inaczej z panelu", () => {
    expect(horyzontZ(null, 15)).toBe(15);
    expect(horyzontZ(50, 15)).toBe(30);
    expect(horyzontZ(null, null)).toBeNull();
  });
});

describe("sprawność z karty urządzenia – jednostka atrybutu", () => {
  it("% → ułamek; ułamek bez zmian; SCOP bezwymiarowy", () => {
    expect(sprawnoscZAtrybutu(92, "%", "sprawnosc")).toBeCloseTo(0.92);
    expect(sprawnoscZAtrybutu(0.92, "-", "sprawnosc")).toBe(0.92);
    expect(sprawnoscZAtrybutu(4.1, undefined, "scop")).toBe(4.1);
  });
  it("wartość niejednoznaczna = brak danych (bez zgadywania)", () => {
    expect(sprawnoscZAtrybutu(92, undefined, "sprawnosc")).toBeNull();
    expect(sprawnoscZAtrybutu(0.92, "%", "sprawnosc")).toBeNull();
    expect(sprawnoscZAtrybutu(92, "-", "sprawnosc")).toBeNull();
    expect(sprawnoscZAtrybutu(410, "%", "scop")).toBeNull();
    expect(sprawnoscZAtrybutu("92", "%", "sprawnosc")).toBeNull();
    expect(sprawnoscZAtrybutu(0, "%", "sprawnosc")).toBeNull();
  });
});

describe("horyzont do weryfikacji", () => {
  it("brak horyzontu = brak kosztu łącznego i wykresu (koszt roczny nadal liczony)", () => {
    const w = obliczPorownanie({ technologie: [{ klucz: "pompa", nosnik: "prad", zakup: 40000, sprawnosc: 4 }], energiaCieplaKWh: 18000, ceny, horyzont: null, obecne: { energiaPaliwaKWh: null, nosnik: null } });
    expect(w.technologie[0].rocznyKoszt).toBe(4500);
    expect(w.technologie[0].kosztLaczny).toBeNull();
    expect(w.wykres).toEqual([]);
  });
});
