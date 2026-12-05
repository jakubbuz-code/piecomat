import { describe, expect, it } from "vitest";
import { mozeZglosic, przejscie, sprawdzPowod, widocznyKontakt } from "./przejscia";

describe("przejścia statusów zapytania", () => {
  it("przyjęcie i odrzucenie tylko z PRZYDZIELONE", () => {
    expect(przejscie("PRZYDZIELONE", "PRZYJETE").ok).toBe(true);
    expect(przejscie("PRZYDZIELONE", "ODRZUCONE").ok).toBe(true);
    expect(przejscie("KONTAKT", "ODRZUCONE").ok).toBe(false);
    expect(przejscie("WYGASLE", "PRZYJETE").ok).toBe(false);
  });
  it("statusy pracy po przyjęciu, nie z zamkniętych", () => {
    expect(przejscie("PRZYJETE", "KONTAKT").ok).toBe(true);
    expect(przejscie("PRZYDZIELONE", "OFERTA").ok).toBe(true);
    expect(przejscie("ODRZUCONE", "KONTAKT").ok).toBe(false);
    expect(przejscie("PRZYJETE", "DO_RECZNEGO_PRZYDZIALU").ok).toBe(false);
    expect(przejscie("KONTAKT", "KONTAKT").ok).toBe(false);
  });
  it("kontakt widoczny dopiero po przyjęciu", () => {
    expect(widocznyKontakt("PRZYDZIELONE")).toBe(false);
    expect(widocznyKontakt("PRZYJETE")).toBe(true);
  });
  it("zgłoszenie niepoprawnego: raz, po przyjęciu, nie po wygranej", () => {
    expect(mozeZglosic("PRZYJETE", false).ok).toBe(true);
    expect(mozeZglosic("PRZYJETE", true).ok).toBe(false);
    expect(mozeZglosic("PRZYDZIELONE", false).ok).toBe(false);
    expect(mozeZglosic("WYGRANA", false).ok).toBe(false);
  });
  it("„Inny powód” wymaga opisu", () => {
    expect(sprawdzPowod("Inny powód", "krótko").ok).toBe(false);
    expect(sprawdzPowod("Inny powód", "klient twierdzi, że nic nie wysyłał").ok).toBe(true);
    expect(sprawdzPowod("cokolwiek", "").ok).toBe(false);
  });
});
