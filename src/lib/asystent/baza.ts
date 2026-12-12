/**
 * Baza wiedzy asystenta: fragmenty z FAQ, poradników (content/poradniki, podział po nagłówkach ##)
 * i reguł dotacji z bazy. Asystent odpowiada WYŁĄCZNIE na podstawie tych fragmentów.
 */
import { kotwica, type Blok, type Inline } from "@/lib/tresci/mdx";
import { FAQ, tekstOdpowiedzi, nazwaGrupy } from "@/lib/tresci/faq";
import type { Poradnik } from "@/lib/tresci/poradniki";
import type { Zrodlo } from "@/lib/tresci/zrodla";
import { etykietyPoziomow, poziomy, type RegulaDotacjiWiersz } from "@/lib/dotacje/reguly";

export type RodzajFragmentu = "faq" | "poradnik" | "dotacje";

export interface Fragment {
  id: string;
  rodzaj: RodzajFragmentu;
  /** Tytuł do wyświetlenia przy cytowaniu (pytanie FAQ albo „Poradnik – sekcja”). */
  tytul: string;
  tekst: string;
  /** Link do miejsca w serwisie, z którego pochodzi fragment. */
  url: string;
  /** Oficjalne źródła cytowane we fragmencie (z datą sprawdzenia). */
  zrodla: Zrodlo[];
  /** Dodatkowe słowa kluczowe (wyższa waga w wyszukiwaniu). */
  slowa: string[];
  demo?: boolean;
}

export function fragmentyFaq(): Fragment[] {
  return FAQ.map((p) => ({
    id: `faq:${p.id}`,
    rodzaj: "faq",
    tytul: p.pytanie,
    tekst: tekstOdpowiedzi(p),
    url: `/faq#${p.id}`,
    zrodla: p.zrodla,
    slowa: [...(p.slowa ?? []), nazwaGrupy(p.grupa)],
  }));
}

const tekstInline = (t: Inline[]) => t.map((e) => e.t).join("");
const tekstBloku = (b: Blok): string =>
  b.typ === "akapit" ? tekstInline(b.tresc) : b.typ === "lista" ? b.elementy.map((e) => `- ${tekstInline(e)}`).join("\n") : b.typ === "uwaga" ? b.tekst : "";

const linkiBloku = (b: Blok): string[] =>
  b.typ === "akapit" ? b.tresc.flatMap((e) => (e.typ === "link" ? [e.href] : [])) : b.typ === "lista" ? b.elementy.flat().flatMap((e) => (e.typ === "link" ? [e.href] : [])) : [];

/** Poradnik dzielimy na sekcje według nagłówków ##; sekcje „Źródła” i „Do uzupełnienia” pomijamy jako treść. */
export function fragmentyPoradnika(p: Poradnik): Fragment[] {
  const wynik: Fragment[] = [];
  let sekcja = { tytul: p.tytul, kotwica: "", teksty: [] as string[], linki: [] as string[] };
  const zrodlaPoradnika = zrodlaZPoradnika(p);
  const zamknij = () => {
    const tekst = sekcja.teksty.join("\n\n").trim();
    if (!tekst) return;
    const zr = zrodlaPoradnika.filter((z) => sekcja.linki.includes(z.url));
    wynik.push({
      id: `poradnik:${p.slug}:${sekcja.kotwica || "wstep"}`,
      rodzaj: "poradnik",
      tytul: sekcja.kotwica ? `${p.tytul} – ${sekcja.tytul}` : p.tytul,
      tekst: sekcja.kotwica ? tekst : `${p.opis}\n\n${tekst}`,
      url: `/poradniki/${p.slug}${sekcja.kotwica ? `#${sekcja.kotwica}` : ""}`,
      zrodla: zr,
      slowa: [p.tytul],
    });
  };
  for (const b of p.bloki) {
    if (b.typ === "naglowek" && b.poziom === 2) {
      zamknij();
      sekcja = { tytul: b.tekst, kotwica: kotwica(b.tekst), teksty: [], linki: [] };
      continue;
    }
    if (/^(źródła|zrodla|do uzupełnienia)/i.test(sekcja.tytul) && sekcja.kotwica) continue;
    const t = b.typ === "naglowek" ? b.tekst : tekstBloku(b);
    if (t) sekcja.teksty.push(t);
    sekcja.linki.push(...linkiBloku(b));
  }
  zamknij();
  return wynik;
}

/** Źródła poradnika: linki https z sekcji „Źródła” (z datą sprawdzenia z nagłówka `zrodlaSprawdzono`). */
export function zrodlaZPoradnika(p: Poradnik): Zrodlo[] {
  const wynik: Zrodlo[] = [];
  let wZrodlach = false;
  for (const b of p.bloki) {
    if (b.typ === "naglowek" && b.poziom === 2) { wZrodlach = /^źródła/i.test(b.tekst); continue; }
    if (!wZrodlach || b.typ !== "lista") continue;
    for (const e of b.elementy.flat()) if (e.typ === "link" && e.href.startsWith("https://")) wynik.push({ nazwa: e.t, url: e.href, sprawdzono: p.aktualizacja });
  }
  return wynik;
}

/** Reguły dotacji zapisane w panelu Piecomatu (tabela RegulaDotacji) jako fragment wiedzy. */
export function fragmentDotacji(r: RegulaDotacjiWiersz | null): Fragment {
  const linie: string[] = [];
  if (!r) {
    linie.push("W bazie Piecomatu nie ma obowiązujących reguł dotacji – kwoty i progi do weryfikacji na stronie programu.");
  } else {
    linie.push(`Reguły dotacji Czyste Powietrze zapisane w Piecomacie (wersja ${r.wersja}${r.demo ? ", dane demo" : ""}).`);
    const d = r.dane;
    for (const poz of poziomy) {
      const p = d.progi[poz];
      if (p.maksDochodWieloosobowe != null || p.maksDochodJednoosobowe != null) {
        linie.push(`Poziom ${etykietyPoziomow[poz]}: próg dochodu ${p.maksDochodWieloosobowe ?? "do weryfikacji"} zł/os. (wieloosobowe), ${p.maksDochodJednoosobowe ?? "do weryfikacji"} zł (jednoosobowe).`);
      }
    }
    for (const [kat, k] of Object.entries(d.kwoty)) {
      const opis = poziomy.map((poz) => `${etykietyPoziomow[poz]}: ${k[poz].kwotaMax ?? "do weryfikacji"} zł`).join(", ");
      linie.push(`Kwoty maksymalne – ${kat}: ${opis}.`);
    }
    if (d.wymagaListyZum.length) linie.push(`Lista ZUM wymagana dla: ${d.wymagaListyZum.join(", ")}.`);
    linie.push(`Zestaw bez montażu: ${d.zestawBezMontazuKwalifikowany ? "kwalifikuje się" : "nie kwalifikuje się do dotacji"}.`);
    if (Object.keys(d.kwoty).length === 0) linie.push("Kwoty w kalkulatorze Piecomatu: do uzupełnienia z dokumentów NFOŚiGW (aktualne kwoty ze strony programu są w FAQ).");
  }
  linie.push("Kalkulator dotacji Piecomatu pokazuje szacunek. Decyzję o dofinansowaniu podejmuje wojewódzki fundusz (WFOŚiGW).");
  return {
    id: "dotacje:reguly",
    rodzaj: "dotacje",
    tytul: "Kalkulator dotacji Piecomatu – zapisane reguły",
    tekst: linie.join("\n"),
    url: "/dotacje",
    zrodla: r?.dane.zrodloUrl ? [{ nazwa: "Źródło reguł (panel Piecomatu)", url: r.dane.zrodloUrl, sprawdzono: "do weryfikacji" }] : [],
    slowa: ["kalkulator dotacji", "szacunek dotacji", "reguły dotacji"],
    demo: r?.demo ?? false,
  };
}

export function zbudujBaze(o: { poradniki: Poradnik[]; regula: RegulaDotacjiWiersz | null }): Fragment[] {
  return [...fragmentyFaq(), ...o.poradniki.flatMap(fragmentyPoradnika), fragmentDotacji(o.regula)];
}
