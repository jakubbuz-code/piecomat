import Link from "next/link";
import { Ikona } from "@/components/ui/Ikona";
import { Kontener } from "@/components/ui/Sekcja";
import { Partner } from "@/components/ui/Odznaka";
import { przedzialyRokuBudowy } from "@/lib/konfiguracja";

const kafelki = [
  { href: "/porownaj/pompa-ciepla-powietrze-woda", ikona: "pompa", nazwa: "Pompa ciepła", opis: "powietrze-woda, gruntowa" },
  { href: "/porownaj/kociol-pellet", ikona: "plomien", nazwa: "Kocioł na pellet", opis: "automatyczny, z zasobnikiem" },
  { href: "/porownaj/kociol-zgazowujacy-drewno", ikona: "drewno", nazwa: "Kocioł na drewno", opis: "zgazowujący, hybrydowy" },
  { href: "/porownaj/kociol-gazowy", ikona: "gaz", nazwa: "Kocioł gazowy", opis: "kondensacyjny" },
  { href: "/porownaj/klimatyzacja-split", ikona: "klima", nazwa: "Klimatyzacja z grzaniem", opis: "split, multi-split" },
  { href: "/nie-wiem", ikona: "pytanie", nazwa: "Nie wiem, co wybrać", opis: "5 pytań i podpowiemy", wyroznienie: true },
];

const kroki = [
  { n: 1, t: "Opisz dom", o: "Kod pocztowy, metraż, rok budowy i kilka prostych pytań. Gdy czegoś nie wiesz, przyjmiemy wartość uśrednioną." },
  { n: 2, t: "Zobacz zestaw i koszt", o: "Moc, urządzenie, osprzęt według schematu producenta, montaż i szacunek dotacji w trzech wersjach." },
  { n: 3, t: "Instalator sprawdza i dzwoni", o: "Sprawdzony instalator z Twojego powiatu weryfikuje konfigurację i przygotowuje wiążącą ofertę." },
];

export default function StronaGlowna() {
  return (
    <>
      <section className="border-b border-ramka">
        <Kontener className="grid items-center gap-10 py-12 md:grid-cols-[1.1fr_1fr] md:py-20">
          <div>
            <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-ramka bg-white px-3 py-1 text-sm font-medium text-pomocniczy">
              <span className="h-2 w-2 rounded-full bg-plomien" /> Dobierz. Policz. Ogrzej.
            </p>
            <h1 className="text-4xl leading-[1.08] md:text-6xl">Dobierz ogrzewanie i poznaj koszt z montażem w 3 minuty</h1>
            <p className="mt-5 max-w-xl text-lg text-pomocniczy">
              Porównaj pompy ciepła, kotły na pellet, drewno i gaz dla swojego domu. Zobacz zestaw według schematu producenta, cenę z montażem i szacunek dotacji.
            </p>
            <ul className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm text-pomocniczy">
              {["Bez rejestracji", "Ranking z danych, nie z reklam", "Weryfikacja instalatora przed zakupem"].map((t) => (
                <li key={t} className="flex items-center gap-2"><Ikona nazwa="check" className="h-4 w-4 text-dotacja" />{t}</li>
              ))}
            </ul>
          </div>
          <form action="/dobor" method="get" className="karta p-5 shadow-[0_20px_60px_-30px_rgba(23,32,51,0.35)] md:p-7">
            <p className="font-naglowek text-xl font-bold">Zacznij od trzech pytań</p>
            <div className="mt-5 space-y-4">
              <div>
                <label htmlFor="kod" className="etykieta">Kod pocztowy</label>
                <input id="kod" name="kod" className="pole" inputMode="numeric" placeholder="np. 32-020" pattern="\d{2}-\d{3}" autoComplete="postal-code" />
              </div>
              <div>
                <label htmlFor="metraz" className="etykieta">Powierzchnia ogrzewana (m²)</label>
                <input id="metraz" name="metraz" className="pole" inputMode="numeric" type="number" min={20} max={1000} placeholder="np. 140" />
              </div>
              <div>
                <label htmlFor="rok" className="etykieta">Rok budowy</label>
                <select id="rok" name="rok" className="pole" defaultValue="">
                  <option value="" disabled>Wybierz przedział</option>
                  {przedzialyRokuBudowy.map((p) => <option key={p.klucz} value={p.klucz}>{p.etykieta}</option>)}
                  <option value="nie_wiem">Nie wiem</option>
                </select>
              </div>
            </div>
            <button className="przycisk mt-6 w-full" type="submit">Dobierz ogrzewanie <Ikona nazwa="strzalka" /></button>
            <p className="mt-3 text-center text-xs text-pomocniczy">Kolejne 4 pytania w następnym kroku. Każde z opcją „nie wiem”.</p>
          </form>
        </Kontener>
      </section>

      <section className="py-14">
        <Kontener>
          <h2 className="text-2xl md:text-3xl">Czym chcesz ogrzewać?</h2>
          <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
            {kafelki.map((k) => (
              <Link key={k.href} href={k.href} className={`karta group flex flex-col gap-3 p-4 transition hover:-translate-y-0.5 hover:border-plomien ${k.wyroznienie ? "border-dashed border-plomien/60 bg-plomien/5" : ""}`}>
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-biel text-plomien"><Ikona nazwa={k.ikona} className="h-6 w-6" /></span>
                <span className="font-semibold leading-tight">{k.nazwa}</span>
                <span className="text-xs text-pomocniczy">{k.opis}</span>
              </Link>
            ))}
          </div>
        </Kontener>
      </section>

      <section className="py-6">
        <Kontener>
          <h2 className="text-2xl md:text-3xl">Jak to działa</h2>
          <ol className="mt-6 grid gap-4 md:grid-cols-3">
            {kroki.map((k) => (
              <li key={k.n} className="karta p-6">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-granat font-naglowek font-extrabold text-biel">{k.n}</span>
                <p className="mt-4 font-naglowek text-lg font-bold">{k.t}</p>
                <p className="mt-2 text-pomocniczy">{k.o}</p>
              </li>
            ))}
          </ol>
        </Kontener>
      </section>

      <section className="py-14">
        <Kontener>
          <div className="flex flex-col items-start justify-between gap-6 rounded-[24px] bg-dotacja p-7 text-white md:flex-row md:items-center md:p-10">
            <div>
              <p className="font-naglowek text-2xl font-extrabold text-white md:text-3xl">Sprawdź, ile dotacji możesz dostać</p>
              <p className="mt-2 max-w-xl text-white/85">Kalkulator na podstawie aktualnych zasad programu Czyste Powietrze. Wynik to szacunek, decyzję podejmuje fundusz.</p>
            </div>
            <Link href="/dotacje" className="inline-flex min-h-12 items-center rounded-przycisk bg-white px-6 font-semibold text-dotacja hover:bg-biel">Policz dotację</Link>
          </div>
        </Kontener>
      </section>

      <section>
        <Kontener>
          <div className="flex min-h-28 items-center justify-between gap-4 rounded-[20px] border border-dashed border-popiol bg-white px-6 py-5 text-pomocniczy">
            <div>
              <Partner />
              <p className="mt-2 text-sm">Miejsce partnera. Widoczne tylko, gdy trwa zatwierdzona kampania. Reklamy nie wpływają na dobór ani ranking.</p>
            </div>
            <span className="hidden text-xs md:block">slot: strona-glowna-pas</span>
          </div>
        </Kontener>
      </section>

      <section className="py-14">
        <Kontener>
          <div className="karta grid gap-6 p-7 md:grid-cols-[1.5fr_1fr] md:items-center md:p-10">
            <div>
              <h2 className="text-2xl md:text-3xl">Jesteś instalatorem?</h2>
              <p className="mt-3 text-pomocniczy">Otrzymuj zapytania z pełną konfiguracją, listą materiałów i wyceną. Do swojej strony, CRM-u albo na e-mail. Ty ustalasz obszar działania i swój cennik prac.</p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row md:justify-end">
              <Link href="/dla-instalatorow/rejestracja" className="przycisk">Zarejestruj firmę</Link>
              <Link href="/dla-instalatorow" className="przycisk-drugi">Jak to działa</Link>
            </div>
          </div>
        </Kontener>
      </section>
    </>
  );
}
