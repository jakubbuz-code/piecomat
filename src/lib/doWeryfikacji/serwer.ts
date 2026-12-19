import "server-only";
import { db } from "@/lib/db";
import { grupyWspolczynnikow, parsujZapis, rozwiazGrupe } from "@/lib/silnik/wspolczynniki";
import { regulaDotacjiNaDzien } from "@/lib/dotacje/serwer";
import { RODZAJE_TRESCI, UMOWA_INSTALATORA } from "@/lib/zgody/rodzaje";
import { poradniki } from "@/lib/tresci/poradniki";

/**
 * Zbiorcza lista „do weryfikacji” (zasada nadrzędna): każdy brak danych technicznych, cen, reguł i treści
 * w jednym miejscu, z linkiem do ekranu, na którym się go uzupełnia. Liczby to liczby braków, nie parametry.
 */
export interface PozycjaListy { nazwa: string; szczegol?: string; href?: string; demo?: boolean }
export interface GrupaListy { klucz: string; tytul: string; opis: string; href: string; liczba: number; pozycje: PozycjaListy[]; czekaNa: string }

const LIMIT = 30;

export async function listaDoWeryfikacji(teraz = new Date()): Promise<GrupaListy[]> {
  const p = db();
  const [produkty, komin, grafiki, producenci, konfig, kody, gminyBezStrefy, regulyAntysmog, stawkiRegionalne, stawkiPuste, produktyBezCeny, schematy, tresci] = await Promise.all([
    p.produkt.findMany({ where: { status: "DO_WERYFIKACJI" }, select: { slug: true, model: true, demo: true, jestOsprzetem: true, producent: { select: { nazwa: true } } }, orderBy: [{ demo: "asc" }, { model: "asc" }] }),
    p.wymaganieKominowe.groupBy({ by: ["produktId"], where: { OR: [{ status: "DO_WERYFIKACJI" }, { poziom: "DO_WERYFIKACJI" }, { sourceUrl: null }] }, _count: { _all: true } }),
    p.grafika.findMany({ where: { licencja: { not: "ZIELONY" } }, select: { id: true, url: true, licencja: true, produkt: { select: { slug: true, model: true } } }, take: LIMIT }),
    p.producent.findMany({ where: { OR: [{ licencjaZdjec: { not: "ZIELONY" } }, { licencjaSchematow: { not: "ZIELONY" } }] }, select: { nazwa: true, licencjaZdjec: true, licencjaSchematow: true }, orderBy: { nazwa: "asc" } }),
    p.konfiguracja.findMany({ where: { klucz: { in: grupyWspolczynnikow.map((g) => g.klucz) } } }),
    p.kodPocztowy.count(),
    p.gmina.count({ where: { strefaKlimatyczna: null } }),
    p.regulaAntysmogowa.findMany({ select: { demo: true, obowiazujeOd: true } }),
    p.stawkaPrac.count({ where: { instalatorId: null } }),
    p.stawkaPrac.count({ where: { instalatorId: null, kwotaBrutto: null } }),
    p.produkt.findMany({ where: { status: "ZWERYFIKOWANE", ceny: { none: {} } }, select: { slug: true, model: true, producent: { select: { nazwa: true } } }, take: LIMIT }),
    p.schematProducenta.findMany({ where: { status: "SZKIC" }, select: { id: true, nazwa: true, producent: true, demo: true }, take: LIMIT }),
    p.trescPrawna.findMany({ where: { obowiazujeOd: { lte: teraz } }, select: { rodzaj: true } }),
  ]);
  const produktyKomin = komin.length ? await p.produkt.findMany({ where: { id: { in: komin.map((k) => k.produktId) } }, select: { id: true, slug: true, model: true, demo: true, producent: { select: { nazwa: true } } } }) : [];
  const ile = new Map(komin.map((k) => [k.produktId, k._count._all]));
  const dotacja = await regulaDotacjiNaDzien(teraz);

  const zapisy = new Map(konfig.map((k) => [k.klucz, { z: parsujZapis(k.wartosc) }]));
  const wsp = grupyWspolczynnikow.flatMap((g) => {
    const zap = zapisy.get(g.klucz)?.z;
    const r = rozwiazGrupe(g, zap, false);
    const puste = g.pola.filter((f) => r.pola[f.pole] == null).map((f) => f.etykieta);
    const powody = [
      r.zrodlo === "spec" ? "wartość ze specyfikacji – do kalibracji" : null,
      r.zrodlo === "demo" ? "wartość pokazowa (demo)" : null,
      puste.length ? `puste pola: ${puste.join(", ")}` : null,
      zap?.szkic ? "szkic czeka na zatwierdzenie" : null,
    ].filter(Boolean);
    return powody.length ? [{ nazwa: g.nazwa, szczegol: powody.join("; "), href: "/panel/wspolczynniki", demo: r.zrodlo === "demo" }] : [];
  });

  const rodzajeZBazy = new Set(tresci.map((t) => t.rodzaj));
  const trescZKodu = RODZAJE_TRESCI.filter((r) => !rodzajeZBazy.has(r.rodzaj)).map((r) => ({
    nazwa: r.tytul, href: "/panel/tresci-prawne",
    szczegol: r.rodzaj === UMOWA_INSTALATORA ? "umowa niewgrana – instalatorzy nie mają czego zaakceptować" : "treść startowa z kodu – do weryfikacji przez prawnika",
  }));

  const grupy: GrupaListy[] = [
    {
      klucz: "produkty", tytul: "Produkty do weryfikacji", opis: "Parametry bez potwierdzenia z karty technicznej lub DTR.", href: "/panel/produkty?f=weryfikacja",
      liczba: produkty.length, czekaNa: "dane techniczne producentów",
      pozycje: produkty.slice(0, LIMIT).map((x) => ({ nazwa: `${x.producent.nazwa} ${x.model}`, szczegol: x.jestOsprzetem ? "osprzęt" : undefined, href: `/panel/produkty/${x.slug}`, demo: x.demo })),
    },
    {
      klucz: "komin", tytul: "Wymagania kominowe bez źródła", opis: "Pozycje bez dokumentu producenta (url, strona, data) albo z poziomem „do weryfikacji”.", href: "/panel/produkty",
      liczba: komin.length, czekaNa: "dokumentacja producentów (DTR, instrukcje montażu)",
      pozycje: produktyKomin.slice(0, LIMIT).map((x) => ({ nazwa: `${x.producent.nazwa} ${x.model}`, szczegol: `${ile.get(x.id)} poz.`, href: `/panel/produkty/${x.slug}`, demo: x.demo })),
    },
    {
      klucz: "ceny", tytul: "Produkty zweryfikowane bez ceny", opis: "Na stronie publicznej pokazujemy „wycena po kontakcie”.", href: "/panel/ceny",
      liczba: produktyBezCeny.length, czekaNa: "cenniki hurtowni lub ceny z panelu",
      pozycje: produktyBezCeny.map((x) => ({ nazwa: `${x.producent.nazwa} ${x.model}`, href: `/panel/produkty/${x.slug}` })),
    },
    {
      klucz: "stawki", tytul: "Cenniki prac (regionalne)", opis: "Bez stawki montaż wyceniany „po kontakcie”.", href: "/panel/cenniki",
      liczba: stawkiRegionalne === 0 ? 1 : stawkiPuste, czekaNa: "stawki prac od właściciela lub instalatorów",
      pozycje: stawkiRegionalne === 0 ? [{ nazwa: "Brak cennika regionalnego", href: "/panel/cenniki" }] : stawkiPuste ? [{ nazwa: `${stawkiPuste} stawek bez kwoty`, href: "/panel/cenniki" }] : [],
    },
    {
      klucz: "grafiki", tytul: "Grafiki bez zielonej licencji", opis: "Publicznie pokazujemy tylko grafiki z licencją „zielony”.", href: "/panel/producenci#grafiki",
      liczba: grafiki.length, czekaNa: "zgody producentów na wykorzystanie zdjęć",
      pozycje: grafiki.map((g) => ({ nazwa: g.produkt ? g.produkt.model : g.url, szczegol: `licencja: ${g.licencja.toLowerCase()}`, href: g.produkt ? `/panel/produkty/${g.produkt.slug}` : "/panel/producenci#grafiki" })),
    },
    {
      klucz: "producenci", tytul: "Producenci bez zgody na zdjęcia lub schematy", opis: "Licencja inna niż „zielony” blokuje publikację materiałów producenta.", href: "/panel/producenci",
      liczba: producenci.length, czekaNa: "zgody producentów",
      pozycje: producenci.slice(0, LIMIT).map((x) => ({ nazwa: x.nazwa, szczegol: `zdjęcia: ${x.licencjaZdjec.toLowerCase()}, schematy: ${x.licencjaSchematow.toLowerCase()}`, href: "/panel/producenci" })),
    },
    {
      klucz: "schematy", tytul: "Schematy producentów w szkicu", opis: "Dobór osprzętu korzysta tylko z zatwierdzonych schematów.", href: "/panel/schematy",
      liczba: schematy.length, czekaNa: "zatwierdzenie nadzoru technicznego",
      pozycje: schematy.map((s) => ({ nazwa: s.nazwa, szczegol: s.producent, href: "/panel/schematy", demo: s.demo })),
    },
    {
      klucz: "wspolczynniki", tytul: "Współczynniki i założenia obliczeń", opis: "Wartości niezatwierdzone, ze specyfikacji do kalibracji albo puste (wynik pokazuje „do weryfikacji”).", href: "/panel/wspolczynniki",
      liczba: wsp.length, czekaNa: "kalibracja i zatwierdzenie nadzoru technicznego; ceny paliw i sprawności do porównania",
      pozycje: wsp,
    },
    {
      klucz: "regiony", tytul: "Kody pocztowe i strefy klimatyczne", opis: "Bez słownika kodów nie da się ustalić powiatu, przepisów ani instalatora.", href: "/panel/regiony",
      liczba: (kody === 0 ? 1 : 0) + (gminyBezStrefy > 0 ? 1 : 0), czekaNa: "plik PNA z TERYT, strefy klimatyczne z normy",
      pozycje: [
        ...(kody === 0 ? [{ nazwa: "Słownik kodów pocztowych pusty", szczegol: "do importu pliku PNA/TERYT", href: "/panel/regiony" }] : []),
        ...(gminyBezStrefy > 0 ? [{ nazwa: `${gminyBezStrefy} gmin bez strefy klimatycznej`, href: "/panel/regiony" }] : []),
      ],
    },
    {
      klucz: "dotacje", tytul: "Reguły dotacji", opis: "Bez obowiązującej reguły kalkulator pokazuje „do weryfikacji”.", href: "/panel/dotacje",
      liczba: !dotacja || dotacja.demo ? 1 : 0, czekaNa: "aktualne zasady programu ze źródłem",
      pozycje: !dotacja ? [{ nazwa: "Brak obowiązującej reguły programu", href: "/panel/dotacje" }] : dotacja.demo ? [{ nazwa: `Reguła w wersji ${dotacja.wersja} jest pokazowa`, href: "/panel/dotacje", demo: true }] : [],
    },
    {
      klucz: "antysmog", tytul: "Przepisy antysmogowe", opis: "Bez reguły dla województwa wynik pokazuje „do weryfikacji”.", href: "/panel/przepisy",
      liczba: regulyAntysmog.filter((r) => !r.demo).length === 0 ? 1 : regulyAntysmog.filter((r) => r.demo).length, czekaNa: "uchwały antysmogowe województw",
      pozycje: regulyAntysmog.filter((r) => !r.demo).length === 0 ? [{ nazwa: "Brak zatwierdzonych reguł antysmogowych", href: "/panel/przepisy" }] : regulyAntysmog.some((r) => r.demo) ? [{ nazwa: `${regulyAntysmog.filter((r) => r.demo).length} reguł pokazowych`, href: "/panel/przepisy", demo: true }] : [],
    },
    {
      klucz: "tresci", tytul: "Treści zgód i umowa instalatora", opis: "Treści wymagające akceptacji prawnika.", href: "/panel/tresci-prawne",
      liczba: trescZKodu.length, czekaNa: "treści od prawnika",
      pozycje: trescZKodu,
    },
    {
      klucz: "poradniki", tytul: "Poradniki – szkice", opis: "Treści w content/poradniki do akceptacji (data aktualizacji do uzupełnienia).", href: "/poradniki",
      liczba: poradniki.filter((x) => /szkic/i.test(x.status)).length, czekaNa: "akceptacja treści poradników",
      pozycje: poradniki.filter((x) => /szkic/i.test(x.status)).map((x) => ({ nazwa: x.tytul, szczegol: `aktualizacja: ${x.aktualizacja}`, href: `/poradniki/${x.slug}` })),
    },
  ];
  return grupy;
}

/** Licznik w menu: suma braków ze wszystkich grup. */
export const sumaBrakow = (g: GrupaListy[]) => g.reduce((a, x) => a + x.liczba, 0);
