import { NextResponse } from "next/server";
import { bazaDostepna } from "@/lib/db";
import { przetworzKolejke } from "@/lib/leady/przyjmij";
import { zaleznosciProdukcyjne } from "@/lib/leady/serwer";
import { sprawdzTerminy } from "@/lib/czasReakcji/serwer";
import { wykonajRetencje } from "@/lib/rodo/serwer";
import { wyslijPrzypomnieniaPrzegladow } from "@/lib/przeglady/serwer";
import { przypomnieniaWnioskow } from "@/lib/wnioski/serwer";
import { dostarczCrm } from "@/lib/sprzedaz/serwer";
import { cronAutoryzowany } from "@/lib/system/cron";
import { usunStareNagrania, wyslijPytaniaOWizyte } from "@/lib/centralka/pomostoweBaza";

export const dynamic = "force-dynamic";

/** Przetwarzanie kolejki wysyłek i terminów przyjęcia (15a). Wywołuj z crona hostingu co minutę: `curl -H "Authorization: Bearer $CRON_SECRET" …/api/cron/kolejka`. */
export async function POST(req: Request) {
  if (!cronAutoryzowany(req.headers.get("authorization"))) return NextResponse.json({ blad: "brak autoryzacji" }, { status: 401 });
  if (!bazaDostepna()) return NextResponse.json({ blad: "brak bazy danych" }, { status: 503 });
  const zal = zaleznosciProdukcyjne();
  const wyniki = await przetworzKolejke(zal);
  const przekazane = await sprawdzTerminy(zal); // czas reakcji (15a)
  const rodo = await wykonajRetencje(); // okresy przechowywania (RODO)
  const przeglady = await wyslijPrzypomnieniaPrzegladow(); // 15c – tylko przy włączonym module i ustawionych parametrach
  const wnioski = await przypomnieniaWnioskow(); // 15d – przypomnienia o brakach przed terminem
  const zdarzeniaCrm = await dostarczCrm(); // etap 15 – zdarzenia zamówień (kolejka z ponawianiem)
  const pytaniaOWizyte = await wyslijPytaniaOWizyte(); // połączenia pomostowe: „Czy instalator był?”
  const nagrania = await usunStareNagrania(); // okres przechowywania nagrań (pusty = bez kasowania)
  return NextResponse.json({ przetworzono: wyniki.length, statusy: wyniki.map((w) => w.status), wygasle: przekazane.length, rodo, przeglady, wnioski, zdarzeniaCrm: zdarzeniaCrm.length, pytaniaOWizyte, nagrania });
}
