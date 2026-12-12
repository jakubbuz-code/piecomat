import { beforeEach, describe, expect, it, vi } from "vitest";
import { rdzen, rdzenie, normalizuj } from "./tekst";
import { type Fragment, fragmentDotacji, fragmentyPoradnika, zbudujBaze } from "./baza";
import { wyszukaj, zbudujIndeks } from "./wyszukiwanie";
import { cytowania, modelAsystenta, ODMOWA, PROMPT_SYSTEMOWY, zapytajModel, DOMYSLNY_MODEL } from "./model";
import { odpowiedz, OSTRZEZENIE, usunDaneOsobowe } from "./odpowiedz";
import { wLimicieAsystenta, wyczyscLimityAsystenta, LIMIT_ASYSTENTA } from "./limit";
import { wczytajPoradniki } from "@/lib/tresci/poradniki";
import { pustaRegula } from "@/lib/dotacje/reguly";

const indeks = zbudujIndeks(zbudujBaze({ poradniki: wczytajPoradniki(), regula: null }));
const pierwszy = (q: string) => wyszukaj(indeks, q)[0]?.fragment.id;

describe("tekst – polskie końcówki", () => {
  it("normalizuje polskie znaki", () => {
    expect(normalizuj("Żółć Łąki")).toBe("zolc laki");
  });
  it("łączy odmiany słów w jeden rdzeń", () => {
    expect(new Set(["pompa", "pompy", "pompę", "pompą"].map((s) => rdzenie(s)[0])).size).toBe(1);
    expect(rdzenie("kotła")).toEqual(rdzenie("kocioł"));
    expect(rdzenie("dofinansowanie")).toEqual(rdzenie("dotacja"));
    expect(rdzenie("piec")).toEqual(rdzenie("kotłem"));
    expect(rdzen("gruntowa")).toBe(rdzen("gruntowej"));
  });
  it("łączy frazę „Czyste Powietrze” i skrót CP", () => {
    expect(rdzenie("w Czystym Powietrzu")).toEqual(rdzenie("CP"));
  });
  it("pomija słowa pomocnicze", () => {
    expect(rdzenie("czy jest to dla mnie")).toEqual([]);
  });
});

describe("baza wiedzy", () => {
  it("zawiera FAQ, poradniki podzielone na sekcje i reguły dotacji", () => {
    const baza = zbudujBaze({ poradniki: wczytajPoradniki(), regula: null });
    expect(baza.filter((f) => f.rodzaj === "faq").length).toBeGreaterThanOrEqual(30);
    expect(baza.some((f) => f.rodzaj === "poradnik" && f.url.includes("#"))).toBe(true);
    expect(baza.filter((f) => f.rodzaj === "dotacje")).toHaveLength(1);
  });
  it("sekcja „Źródła” poradnika nie jest treścią, ale linki trafiają do źródeł fragmentu", () => {
    const p = wczytajPoradniki().find((x) => x.slug === "czyste-powietrze-2026-krok-po-kroku")!;
    const fr = fragmentyPoradnika(p);
    expect(fr.some((f) => /źródła/i.test(f.tytul))).toBe(false);
    expect(fr.some((f) => f.zrodla.some((z) => z.url.startsWith("https://czystepowietrze.gov.pl")))).toBe(true);
  });
  it("reguła bez kwot: fragment mówi „do uzupełnienia”, bez wymyślonych liczb", () => {
    const f = fragmentDotacji({ wersja: 1, dane: pustaRegula(), obowiazujeOd: null, obowiazujeDo: null });
    expect(f.tekst).toMatch(/do uzupełnienia/);
    expect(f.tekst).not.toMatch(/\d{3}/);
  });
});

describe("wyszukiwanie", () => {
  it("znajduje właściwe pytanie mimo odmiany słów", () => {
    expect(pierwszy("Ile dotacji dostanę na pompę ciepła?")).toBe("faq:ile-dotacji-pompa-ciepla");
    expect(pierwszy("jakie są progi dochodowe w czystym powietrzu")).toBe("faq:czyste-powietrze-progi-dochodowe");
    expect(pierwszy("Czy kocioł gazowy ma dofinansowanie?")).toBe("faq:kociol-gazowy-dotacja");
    expect(pierwszy("co to jest lista ZUM")).toMatch(/lista-zum/);
    expect(pierwszy("czy potrzebuję bufora do pompy")).toBe("faq:pompa-ciepla-bufor");
    expect(pierwszy("komin a nowy piec")).toMatch(/^poradnik:komin-a-nowy-kociol/);
    expect(pierwszy("SCOP")).toBe("faq:co-to-scop");
    expect(pierwszy("komin")).toBeTruthy();
  });
  it("odmawia przy pytaniach spoza bazy", () => {
    for (const q of ["Jaka będzie pogoda?", "Jaka będzie pogoda jutro w Krakowie?", "Kto wygrał mecz?", "ile kosztuje bitcoin", "przepis na pierogi z kapustą", "Czy mogę dostać dotację na fotowoltaikę?", "czy jest to dla mnie"]) {
      expect(wyszukaj(indeks, q), q).toEqual([]);
    }
  });
});

describe("odpowiedź asystenta", () => {
  it("tryb bez klucza: fragmenty z linkami do FAQ i ostrzeżeniem", async () => {
    const w = await odpowiedz("Ile dotacji na kocioł na pellet?", { indeks, zModelem: false });
    expect(w.tryb).toBe("wyszukiwanie");
    expect(w.znaleziono).toBe(true);
    expect(w.zrodla[0].url).toBe("/faq#ile-dotacji-kociol-pellet");
    expect(w.zrodla[0].zewnetrzne[0].url).toMatch(/^https:\/\/czystepowietrze\.gov\.pl/);
    expect(w.zrodla[0].wycinek).toBeTruthy();
    expect(w.ostrzezenie).toBe(OSTRZEZENIE);
  });
  it("odmowa: „nie mam tego w zweryfikowanych danych – do weryfikacji” i bez wywołania modelu", async () => {
    const model = vi.fn();
    const w = await odpowiedz("Jaki jest kurs euro?", { indeks, zModelem: true, model });
    expect(w.znaleziono).toBe(false);
    expect(w.tekst).toContain("Nie mam tego w zweryfikowanych danych – do weryfikacji");
    expect(model).not.toHaveBeenCalled();
  });
  it("tryb z modelem: dostaje tylko znalezione fragmenty, zwraca zacytowane źródła", async () => {
    const model = vi.fn(async (_p: string, _f: Fragment[]) => ({ ok: true as const, tekst: "Na kocioł na pellet maksymalnie 8 200 zł na poziomie podstawowym [1].", model: "claude-opus-5-5" }));
    const w = await odpowiedz("Ile dotacji na kocioł na pellet?", { indeks, zModelem: true, model });
    const fragmenty = model.mock.calls[0][1];
    expect(fragmenty[0].id).toBe("faq:ile-dotacji-kociol-pellet");
    expect(w.tryb).toBe("model");
    expect(w.zrodla).toHaveLength(1);
    expect(w.zrodla[0].url).toBe("/faq#ile-dotacji-kociol-pellet");
  });
  it("model odpowiada odmową → odmowa bez źródeł", async () => {
    const w = await odpowiedz("Ile dotacji na pompę ciepła?", { indeks, zModelem: true, model: async () => ({ ok: true, tekst: ODMOWA, model: "x" }) });
    expect(w.znaleziono).toBe(false);
    expect(w.zrodla).toEqual([]);
  });
  it("błąd modelu → fragmenty z wyszukiwarki i uwaga", async () => {
    const w = await odpowiedz("Ile dotacji na pompę ciepła?", { indeks, zModelem: true, model: async () => ({ ok: false, powod: "status 500" }) });
    expect(w.tryb).toBe("wyszukiwanie");
    expect(w.uwaga).toMatch(/niedostępny/);
  });
  it("usuwa dane osobowe z pytania", () => {
    expect(usunDaneOsobowe("mój tel 600 700 800, mail jan@x.pl, pesel 85010112345")).toBe("mój tel [usunięto numer], mail [usunięto e-mail], pesel [usunięto numer]");
  });
});

describe("model (API Anthropic przez fetch)", () => {
  it("model z ASYSTENT_MODEL; fable/mythos i niepoprawne identyfikatory → domyślny", () => {
    expect(modelAsystenta({})).toBe(DOMYSLNY_MODEL);
    expect(modelAsystenta({ ASYSTENT_MODEL: "claude-sonnet-5-5" })).toBe("claude-sonnet-5-5");
    const ost = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(modelAsystenta({ ASYSTENT_MODEL: "claude-fable-5-2" })).toBe(DOMYSLNY_MODEL);
    expect(modelAsystenta({ ASYSTENT_MODEL: "gpt; rm" })).toBe(DOMYSLNY_MODEL);
    ost.mockRestore();
  });
  it("wysyła poprawne żądanie i czyta tekst z odpowiedzi", async () => {
    const fetch = vi.fn(async (_u: string, _i: RequestInit) => new Response(JSON.stringify({ stop_reason: "end_turn", model: "claude-opus-5-5", content: [{ type: "thinking", thinking: "" }, { type: "text", text: "Odpowiedź [1]." }] })));
    const w = await zapytajModel("pytanie", [{ id: "a", rodzaj: "faq", tytul: "T", tekst: "treść", url: "/faq#a", zrodla: [], slowa: [] }], { env: { ANTHROPIC_API_KEY: "k" }, fetch });
    expect(w).toEqual({ ok: true, tekst: "Odpowiedź [1].", model: "claude-opus-5-5" });
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe("https://api.anthropic.com/v1/messages");
    const h = init.headers as Record<string, string>;
    expect(h["x-api-key"]).toBe("k");
    expect(h["anthropic-version"]).toBe("2026-10-21");
    const cialo = JSON.parse(init.body as string);
    expect(cialo.model).toBe("claude-opus-5-5");
    expect(cialo.system).toBe(PROMPT_SYSTEMOWY);
    expect(cialo.temperature).toBeUndefined();
    expect(cialo.messages[0].content).toContain('<fragment nr="1" tytul="T">');
  });
  it("bez klucza, przy odmowie i błędzie HTTP – brak odpowiedzi modelu", async () => {
    expect((await zapytajModel("p", [], { env: {} })).ok).toBe(false);
    const odmowa = vi.fn(async () => new Response(JSON.stringify({ stop_reason: "refusal", content: [] })));
    expect((await zapytajModel("p", [], { env: { ANTHROPIC_API_KEY: "k" }, fetch: odmowa })).ok).toBe(false);
    const blad = vi.fn(async () => new Response("x", { status: 529 }));
    expect(await zapytajModel("p", [], { env: { ANTHROPIC_API_KEY: "k" }, fetch: blad })).toEqual({ ok: false, powod: "API zwróciło status 529" });
  });
  it("cytowania: tylko istniejące numery", () => {
    expect(cytowania("a [2] b [1] c [9] [2]", 3)).toEqual([1, 2]);
  });
});

describe("limit zapytań na IP", () => {
  beforeEach(() => wyczyscLimityAsystenta());
  it("blokuje po przekroczeniu limitu w oknie i odblokowuje po godzinie", () => {
    const t = 1_000_000;
    for (let i = 0; i < LIMIT_ASYSTENTA.naIp; i++) expect(wLimicieAsystenta("1.2.3.4", t)).toBe(true);
    expect(wLimicieAsystenta("1.2.3.4", t)).toBe(false);
    expect(wLimicieAsystenta("5.6.7.8", t)).toBe(true);
    expect(wLimicieAsystenta("1.2.3.4", t + 3600_000)).toBe(true);
  });
});
