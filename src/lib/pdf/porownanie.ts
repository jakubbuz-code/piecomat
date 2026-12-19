import "server-only";
import { kw, kwota, DO_WERYFIKACJI } from "@/lib/format";
import { etykietyNosnikow, nosnikiPorownania } from "@/lib/silnik/wspolczynniki";
import { etykietaDotacji } from "@/lib/dotacje/reguly";
import type { DanePorownania } from "@/lib/porownanie/serwer";
import { K } from "./wycena";
import { nowyPdf } from "./wspolne";
import { dodajReklamePdf, type ReklamaPdf } from "./reklama";

const liczba = new Intl.NumberFormat("pl-PL", { maximumFractionDigits: 3 });

/** PDF porównania źródeł ciepła (sekcja 8a): te same liczby i założenia co na stronie; do pobrania i jako załącznik zapytania. */
export async function pdfPorownania(d: DanePorownania, teraz = new Date(), reklama: ReklamaPdf | null = null): Promise<Uint8Array> {
  const { doc, u } = await nowyPdf({
    tytul: "Porównanie źródeł ciepła", podtytul: "Przygotowane {data}. To szacunek, nie oferta – wiążącą wycenę przygotuje instalator po weryfikacji.",
    demo: d.demo, teraz, opisStopki: "Porównanie",
  });
  if (d.demo) u.tekst("To porównanie zawiera dane pokazowe (demo).", { rozmiar: 9, bold: true, kolor: K.zar, odstep: 2 });

  u.naglowek("Dom");
  u.wiersz("Lokalizacja", d.lok ? `${d.lok.kod} ${d.lok.gmina}, pow. ${d.lok.powiat}` : `${d.dane.kodPocztowy || "—"} (kod nierozpoznany)`);
  u.wiersz("Zapotrzebowanie na moc grzewczą", kw(d.wynik.mocKw), { bold: true });
  u.wiersz("Roczna energia cieplna C.O.", d.energiaCieplaKWh == null ? DO_WERYFIKACJI : `${Math.round(d.energiaCieplaKWh).toLocaleString("pl-PL")} kWh`);

  for (const w of d.wiersze) {
    u.naglowek(w.t.nazwa);
    u.wiersz("Zestaw", w.zestaw ? `${w.zestaw.produkt.producent} ${w.zestaw.produkt.model}${w.zestaw.produkt.demo ? " (demo)" : ""}` : "brak urządzenia o tej mocy");
    u.wiersz("Koszt z montażem", kwota(w.zakup));
    u.wiersz("Szacunek dotacji", w.dotacja != null ? kwota(w.dotacja) : etykietaDotacji(w.szacunek), { kolor: K.dotacja });
    u.wiersz("Sprawność / SCOP", w.sprawnosc == null ? "brak danych" : w.t.klucz === "pompa" ? `SCOP ${liczba.format(w.sprawnosc)}` : `${Math.round(w.sprawnosc * 100)}%`, { pod: w.zrodloSprawnosci });
    u.wiersz("Roczny koszt ogrzewania", w.rocznyKoszt == null ? DO_WERYFIKACJI : kwota(Math.round(w.rocznyKoszt)));
    u.wiersz(d.horyzont == null ? "Koszt łączny (Horyzont do weryfikacji)" : `Koszt łączny po ${d.horyzont} latach${d.zrodloHoryzontu === "demo" ? " (demo)" : ""}`, w.kosztLaczny == null ? "do wyliczenia" : kwota(Math.round(w.kosztLaczny)), { bold: true });
    u.wiersz("Okres zwrotu", w.zwrotOpis);
    if (w.przepisy.status === "niedozwolone" || w.przepisy.status === "do_weryfikacji") u.tekst(`Przepisy antysmogowe: ${w.przepisy.status === "niedozwolone" ? "niedozwolone w regionie" : "do weryfikacji"} – ${w.przepisy.powod}`, { rozmiar: 8.5, kolor: K.bursztyn });
  }

  u.naglowek("Założenia");
  u.tekst(`Ceny energii (zł/kWh): ${nosnikiPorownania.map((n) => `${etykietyNosnikow[n].toLowerCase()} ${d.ceny[n] == null ? DO_WERYFIKACJI : liczba.format(d.ceny[n]!)}${d.zrodloCen[n] === "klient" ? " (podana przez klienta)" : ""}`).join(", ")}.`, { rozmiar: 9 });
  u.tekst(`${d.horyzont == null ? "Horyzont do weryfikacji" : `Horyzont: ${d.horyzont} lat${d.zrodloHoryzontu === "demo" ? " (demo)" : ""}`}, stałe ceny. Koszt roczny = energia cieplna × cena ÷ sprawność. Bez C.W.U., serwisu, inflacji. Dotacja wg reguł programu; decyzję podejmuje fundusz.`, { rozmiar: 9 });
  u.tekst("Porównanie nie uwzględnia reklam ani płatnych wyróżnień.", { rozmiar: 9 });
  for (const z of d.wynik.zalozenia) u.tekst(`• ${z}`, { rozmiar: 9 });
  await dodajReklamePdf(doc, u, reklama);
  return doc.save();
}
