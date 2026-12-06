import { describe, expect, it, vi } from "vitest";
import { adapterAnalityki, bezpiecznaSciezka, dostawcaAnalityki, ETAPY_ANALITYKI, oczyscZdarzenie, zglos, type ZdarzenieAnalityki } from "./analityka";
import { ETAPY_SCIEZKI } from "@/lib/sciezka/lejek";

describe("analityka – dostawca", () => {
  it("pusty, nieznany albo brak zmiennej = „brak” (wyłączona)", () => {
    expect(dostawcaAnalityki(undefined)).toBe("brak");
    expect(dostawcaAnalityki("")).toBe("brak");
    expect(dostawcaAnalityki("google")).toBe("brak");
    expect(dostawcaAnalityki(" Dziennik ")).toBe("dziennik");
  });
  it("etapy lejka są podzbiorem etapów ścieżki (src/lib/sciezka)", () => {
    for (const e of ETAPY_ANALITYKI) expect(ETAPY_SCIEZKI).toContain(e);
  });
});

describe("analityka – bez danych osobowych", () => {
  it("adres bez parametrów i kotwicy, tokeny zamaskowane", () => {
    expect(bezpiecznaSciezka("/dobor/wynik?kod=30-001&metraz=140")).toBe("/dobor/wynik");
    expect(bezpiecznaSciezka("/strefa-klienta/eyJhbGciOi.abc.def#x")).toBe("/strefa-klienta/[token]");
    expect(bezpiecznaSciezka("/konto/aktywuj/sekret")).toBe("/konto/aktywuj/[token]");
    expect(bezpiecznaSciezka("?a=1")).toBe("/");
  });
  it("odrzuca nieznane etapy i czyści pola tekstowe", () => {
    expect(oczyscZdarzenie({ nazwa: "PRZYJETE" } as unknown as ZdarzenieAnalityki)).toBeNull();
    expect(oczyscZdarzenie({ nazwa: "WYNIK", kategoria: "kociol-pellet<script>", wojewodztwo: "małopolskie" })).toEqual({ nazwa: "WYNIK", kategoria: "kociol-pelletscript", wojewodztwo: "małopolskie" });
  });
});

describe("analityka – zgoda", () => {
  const okno: { pcmAnalityka?: ZdarzenieAnalityki[] } = {};
  const dziennik = adapterAnalityki("dziennik", okno);
  vi.spyOn(console, "debug").mockImplementation(() => {});

  it("bez zgody statystycznej nic nie jest wysyłane", () => {
    expect(zglos({ nazwa: "START_DOBORU" }, { ciasteczkoZgod: null, adapter: dziennik })).toBe(false);
    expect(zglos({ nazwa: "START_DOBORU" }, { ciasteczkoZgod: "v1.s0.m1", adapter: dziennik })).toBe(false);
    expect(okno.pcmAnalityka).toBeUndefined();
  });
  it("po zgodzie – zdarzenie trafia do dostawcy", () => {
    expect(zglos({ nazwa: "odslona", sciezka: "/dobor?kod=30-001" }, { ciasteczkoZgod: "v1.s1.m0", adapter: dziennik })).toBe(true);
    expect(okno.pcmAnalityka).toEqual([{ nazwa: "odslona", sciezka: "/dobor" }]);
  });
  it("dostawca „brak” nic nie robi nawet po zgodzie", () => {
    expect(zglos({ nazwa: "WYNIK" }, { ciasteczkoZgod: "v1.s1.m1", adapter: adapterAnalityki("brak") })).toBe(false);
  });
});
