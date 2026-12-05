import { describe, expect, it } from "vitest";
import { wybierzNastepnego } from "./kolejnosc";

describe("kolejny instalator", () => {
  it("bierze pierwszego, który jeszcze nie miał zapytania", () => expect(wybierzNastepnego(["a", "b", "c"], ["a"], 0, 2)).toBe("b"));
  it("pomija wszystkich poprzednich", () => expect(wybierzNastepnego(["a", "b", "c"], ["a", "b"], 1, 2)).toBe("c"));
  it("po limicie przekazań – kolejka ręczna", () => expect(wybierzNastepnego(["a", "b", "c"], ["a", "b"], 2, 2)).toBeNull());
  it("brak kandydatów – kolejka ręczna", () => expect(wybierzNastepnego(["a"], ["a"], 0, 5)).toBeNull());
});
