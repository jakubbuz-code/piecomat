import { describe, expect, it } from "vitest";
import { ulozKolejke } from "./kolejka";

const P = [
  { instalatorId: "a", woj: "małopolskie", powiat: null, kolejnosc: 1 },
  { instalatorId: "b", woj: "małopolskie", powiat: "nowotarski", kolejnosc: 1 },
  { instalatorId: "b", woj: "małopolskie", powiat: null, kolejnosc: 2 },
  { instalatorId: "c", woj: "małopolskie", powiat: null, kolejnosc: 3 },
];
const I = [
  { id: "a", aktywny: true, wstrzymany: false, kategorie: ["kociol-pellet"] },
  { id: "b", aktywny: true, wstrzymany: false, kategorie: ["kociol-pellet", "pompa"] },
  { id: "c", aktywny: true, wstrzymany: true, kategorie: ["kociol-pellet"] },
];

describe("kolejka przydziału", () => {
  it("powiat przed województwem, bez duplikatów", () => expect(ulozKolejke(P, I, "małopolskie", "nowotarski", "kociol-pellet")).toEqual(["b", "a"]));
  it("bez przydziału na powiat – kolejność województwa", () => expect(ulozKolejke(P, I, "małopolskie", "wielicki", "kociol-pellet")).toEqual(["a", "b"]));
  it("pomija wstrzymanych i bez kategorii", () => expect(ulozKolejke(P, I, "małopolskie", "wielicki", "pompa")).toEqual(["b"]));
  it("wielkość liter w nazwach nie ma znaczenia", () => expect(ulozKolejke(P, I, "Małopolskie", "Nowotarski")).toEqual(["b", "a"]));
  it("inne województwo – pusto", () => expect(ulozKolejke(P, I, "śląskie", null)).toEqual([]));
});
