import "server-only";
import { dobierz } from "@/lib/dobor";
import { lokalizacjaZKodu } from "@/lib/demo/regiony";
import { kategoria as kat } from "@/lib/demo/katalog";
import { daneZParametrow, klasaZParametru, kominZParametru } from "@/lib/parametry";
import { zbudujZestaw } from "@/lib/zestawy";
import { rekomendowanyInstalator } from "@/lib/demo/operacje";
import { stawkiDoWyceny } from "@/lib/cenniki/serwer";

type SP = Record<string, string | string[] | undefined>;

/** Wynik doboru i zestaw z parametrów adresu (stawki prac z bazy) – wspólne dla strony wyniku i PDF z wyceną. */
export async function wycenaZParametrow(sp: SP) {
  const dane = daneZParametrow(sp);
  const wynik = dobierz(dane);
  const lok = lokalizacjaZKodu(dane.kodPocztowy);
  const wybrana = typeof sp.kat === "string" && kat(sp.kat) ? sp.kat : wynik.temperaturaZasilania === "W35" ? "pompa-ciepla-powietrze-woda" : "kociol-pellet";
  const klasa = klasaZParametru(sp);
  const komin = kominZParametru(sp);
  const woj = lok?.wojewodztwo ?? "";
  const powiat = lok?.powiat ?? "";
  const inst = lok ? rekomendowanyInstalator(woj, powiat, wybrana) : null;
  const stawki = await stawkiDoWyceny(lok ? woj : null, inst?.id);
  const zestaw = zbudujZestaw({ kategoria: wybrana, mocKw: wynik.mocKw, klasa, woj, powiat, komin, instalatorId: inst?.id, nazwaInstalatora: inst?.nazwa, stawki });
  return { dane, wynik, lok, wybrana, klasa, komin, woj, powiat, inst, zestaw };
}
