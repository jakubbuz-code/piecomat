/**
 * Dane pokazowe połączeń pomostowych (staging, zrzuty ekranu): `npm run db:seed:polaczenia-demo`.
 * Działa tylko przy DEMO_MODE=true. Włącza moduł i centralkę (atrapa operatora, komunikat pokazowy), dopisuje
 * firmom demo telefon pokazowy (jeśli brak) i tworzy 5 zapytań demo (numery PCM-2026-9xxxx) w różnych stanach.
 * Ponowne uruchomienie usuwa poprzednie zapytania pokazowe tego skryptu i tworzy je od nowa.
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const PREFIKS = "PCM-2026-9";
const FIRMY: Record<string, string> = { i1: "Demo Instal Kraków", i2: "Demo Ciepło Podhale", i3: "Demo Termo Warszawa" };
const h = (n: number) => new Date(Date.now() + n * 3_600_000);

async function main() {
  if (process.env.DEMO_MODE !== "true") {
    console.log("DEMO_MODE nie jest ustawione na true – dane pokazowe połączeń nie zostały wgrane.");
    return;
  }
  const p = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
  try {
    const stare = await p.zapytanie.findMany({ where: { numer: { startsWith: PREFIKS }, demo: true }, select: { id: true } });
    const ids = stare.map((z) => z.id);
    await p.sprzecznoscPolaczenia.deleteMany({ where: { polaczenie: { zapytanieId: { in: ids } } } });
    await p.wynikKontaktu.deleteMany({ where: { zapytanieId: { in: ids } } });
    await p.polaczenieTelefoniczne.deleteMany({ where: { zapytanieId: { in: ids } } });
    await p.przydzialZapytania.deleteMany({ where: { zapytanieId: { in: ids } } });
    await p.logAudytu.deleteMany({ where: { obiektId: { in: ids } } });
    await p.zapytanie.deleteMany({ where: { id: { in: ids } } });

    await p.konfiguracja.upsert({
      where: { klucz: "centralka.ustawienia" },
      update: {},
      create: { klucz: "centralka.ustawienia", wartosc: { wlaczony: true, nagrywanie: true, komunikatNagrywania: "Rozmowa jest nagrywana (treść pokazowa – do ustalenia przez właściciela).", sekretWebhooka: null }, zatwierdzil: "demo" },
    });
    await p.konfiguracja.upsert({ where: { klucz: "centralka.pomostowe" }, update: {}, create: { klucz: "centralka.pomostowe", wartosc: { wlaczony: true }, zatwierdzil: "demo" } });
    for (const [id, tel] of [["i1", "500000001"], ["i2", "500000002"], ["i3", "500000003"]] as const) {
      await p.instalator.updateMany({ where: { id, demo: true, telefon: null }, data: { telefon: tel } });
    }

    let n = 1;
    const zapytanie = (status: "PRZYDZIELONE" | "OGLEDZINY" | "DO_RECZNEGO_PRZYDZIALU", instalatorId: string | null, utworzono: Date, o: { imie: string; powiat: string; gmina: string; kod: string }) =>
      p.zapytanie.create({
        data: {
          numer: `${PREFIKS}${String(n++).padStart(4, "0")}`, status, imie: o.imie, telefon: `60000000${n}`, email: `klient${n}@example.com`, kodPocztowy: o.kod,
          wojewodztwo: "małopolskie", powiat: o.powiat, gminaId: o.gmina, kategoria: "kociol-pellet", daneDomu: { metraz: 140, rokBudowy: "1995", ocieplenie: "czesciowe" },
          instalatorId, utworzono, demo: true, typZapytania: "OGLEDZINY", przyjeto: status === "OGLEDZINY" ? h(-20) : null,
        },
      });
    const przydzial = async (zapytanieId: string, instalatorId: string, od: Date, wynik: "AKTYWNY" | "STRACONY" | "WYGASLY" | "SPOTKANIE" = "AKTYWNY") => {
      const pr = await p.przydzialZapytania.create({ data: { zapytanieId, instalatorId, przydzielono: od, termin: new Date(od.getTime() + 48 * 3_600_000), wynik, zakonczono: wynik === "AKTYWNY" ? null : h(-1) } });
      if (wynik === "AKTYWNY") await p.zapytanie.update({ where: { id: zapytanieId }, data: { terminPrzyjecia: pr.termin } });
      await p.logAudytu.create({ data: { akcja: "pomostowe.sms", obiekt: "Zapytanie", obiektId: zapytanieId, zmiany: { kto: "system", instalatorId, firma: FIRMY[instalatorId] ?? instalatorId, wynik: "wysłano (bramka SMS – atrapa)" } } });
      return pr;
    };
    let k = 0;
    const polaczenie = (zapytanieId: string, instalatorId: string, przydzialId: string, kiedy: Date, czas: number | null, kierunek = "z_panelu") =>
      p.polaczenieTelefoniczne.create({
        data: {
          zapytanieId, instalatorId, przydzialId, kierunek, operator: "atrapa", zewnetrzneId: `atrapa-demo-${Date.now()}-${k++}`, rozpoczeto: kiedy, demo: true, kto: "instalator@demo.piecomat.pl", nagrywane: true,
          status: czas == null ? "NIEODEBRANE" : "ZAKONCZONE", odebrane: czas != null, odebrano: czas != null ? kiedy : null, zakonczono: new Date(kiedy.getTime() + (czas ?? 20) * 1000), czasSekund: czas ?? 0,
          nagranieUrl: czas != null ? `atrapa:nagranie/demo-${k}` : null,
        },
      });

    // 1. Do kontaktu: dwie nieodebrane próby (liczone 2 z 3).
    const z1 = await zapytanie("PRZYDZIELONE", "i1", h(-5), { imie: "Anna", powiat: "wielicki", gmina: "Wieliczka", kod: "32-020" });
    const p1 = await przydzial(z1.id, "i1", h(-5));
    await polaczenie(z1.id, "i1", p1.id, h(-4.5), null);
    await polaczenie(z1.id, "i1", p1.id, h(-1.2), null);
    // 2. Odebrana rozmowa z nagraniem – można oznaczyć „spotkanie umówione”.
    const z2 = await zapytanie("PRZYDZIELONE", "i1", h(-20), { imie: "Bogdan", powiat: "krakowski", gmina: "Skawina", kod: "32-050" });
    const p2 = await przydzial(z2.id, "i1", h(-20));
    await polaczenie(z2.id, "i1", p2.id, h(-19), null);
    await polaczenie(z2.id, "i1", p2.id, h(-2), 184);
    // 3. Spotkanie umówione (kontakt widoczny).
    const z3 = await zapytanie("OGLEDZINY", "i1", h(-30), { imie: "Celina", powiat: "myślenicki", gmina: "Myślenice", kod: "32-400" });
    const p3 = await przydzial(z3.id, "i1", h(-30), "SPOTKANIE");
    await polaczenie(z3.id, "i1", p3.id, h(-28), 240);
    await p.wynikKontaktu.create({ data: { zapytanieId: z3.id, instalatorId: "i1", przydzialId: p3.id, wynik: "SPOTKANIE_UMOWIONE", terminSpotkania: h(26), kto: "instalator@demo.piecomat.pl", demo: true } });
    // 4. Stracony u i2 (rozmowa była), teraz u i1 – do sprawdzenia przez nadzór (sprzeczność).
    const z4 = await zapytanie("PRZYDZIELONE", "i1", h(-40), { imie: "Dariusz", powiat: "wielicki", gmina: "Niepołomice", kod: "32-005" });
    const p4a = await przydzial(z4.id, "i2", h(-40), "STRACONY");
    await polaczenie(z4.id, "i2", p4a.id, h(-39), 205);
    await p.wynikKontaktu.create({ data: { zapytanieId: z4.id, instalatorId: "i2", przydzialId: p4a.id, wynik: "KONTAKT_STRACONY", powod: "rezygnacja_klienta", kto: "instalator-i2@demo.piecomat.pl", demo: true } });
    await przydzial(z4.id, "i1", h(-3));
    // 5. Kolejka konsultanta po wyczerpaniu przekazań.
    const z5 = await zapytanie("DO_RECZNEGO_PRZYDZIALU", null, h(-120), { imie: "Ewa", powiat: "nowotarski", gmina: "Nowy Targ", kod: "34-400" });
    await przydzial(z5.id, "i3", h(-120), "WYGASLY");
    const p5b = await przydzial(z5.id, "i2", h(-70), "STRACONY");
    await polaczenie(z5.id, "i2", p5b.id, h(-69), null);
    await polaczenie(z5.id, "i2", p5b.id, h(-66), null);
    await polaczenie(z5.id, "i2", p5b.id, h(-62), null);
    await p.wynikKontaktu.create({ data: { zapytanieId: z5.id, instalatorId: "i2", przydzialId: p5b.id, wynik: "KONTAKT_STRACONY", powod: "brak_kontaktu", kto: "instalator-i2@demo.piecomat.pl", demo: true } });
    console.log("Dane pokazowe połączeń pomostowych wgrane:", [z1, z2, z3, z4, z5].map((z) => z.numer).join(", "));
  } finally {
    await p.$disconnect();
  }
}

main();
