import Link from "next/link";
import { TytulPanelu } from "@/components/panel/Powloka";
import { wymagajRoli } from "@/lib/sesja";
import { domyslneUstawienia } from "@/lib/leady/przyjmij";
import type { LeadV1, PodgladLeadaV1 } from "@/lib/leady/typy";
import { ETYKIETY_STATUSU } from "@/lib/zapytania/przejscia";

export const metadata = { title: "Dokumentacja API dla instalatorów" };

const STATUSY_API = ["PRZYJETE", "ODRZUCONE", "KONTAKT", "OGLEDZINY", "OFERTA", "MONTAZ", "WYGRANA", "PRZEGRANA"] as const;

// Przykłady struktury – wartości fikcyjne (pola bez danych = null, „do weryfikacji”).
const podglad: PodgladLeadaV1 = {
  wersja: 1,
  zdarzenie: "zapytanie.przydzielone",
  numer: "PCM-2026-00001",
  utworzono: "2026-12-05T10:30:00.000Z",
  typZapytania: "wycena",
  klient: null,
  lokalizacja: { wojewodztwo: "małopolskie", powiat: "wielicki", gmina: "Wieliczka" },
  dom: { metraz: 140, rokBudowy: "nie_wiem", ocieplenie: "czesciowe", ogrzewanie: "grzejniki", komin: "bez_wkladu" },
  moc: { kw: null, zakresKw: null, doWeryfikacji: true },
  zestaw: { kategoria: "kociol-pellet", produkt: null, wersja: "srednia" },
  bom: null,
  wycena: { sumaBrutto: null, cennik: null, kompletny: false, doWeryfikacji: ["Moc do weryfikacji – instalator dobierze zestaw po rozmowie lub oględzinach."] },
  dotacja: null,
  termin: "do_3_miesiecy",
  maOferteDoSprawdzenia: false,
};
const przyklad: LeadV1 = {
  wersja: 1,
  zdarzenie: "zapytanie.przyjete",
  numer: "PCM-2026-00001",
  utworzono: "2026-12-05T10:30:00.000Z",
  typZapytania: "wycena",
  klient: { imie: "Anna", telefon: "+48600000000", email: "anna@example.com" },
  lokalizacja: { kodPocztowy: "32-020", wojewodztwo: "małopolskie", powiat: "wielicki", gmina: "Wieliczka" },
  dom: { metraz: 140, rokBudowy: "nie_wiem" },
  wynikDoboru: null,
  moc: { kw: null, zakresKw: null, doWeryfikacji: true },
  zestaw: { kategoria: "kociol-pellet", produkt: null, wersja: "srednia" },
  bom: null,
  wycena: { sumaBrutto: null, cennik: null, kompletny: false, doWeryfikacji: ["Moc do weryfikacji – instalator dobierze zestaw po rozmowie lub oględzinach."] },
  dotacja: null,
  termin: "do_3_miesiecy",
  wiadomosc: null,
  kwotaOfertyBrutto: null,
  zgody: [{ rodzaj: "przekazanie_instalatorom", udzielona: true, wersjaTresci: 1, kiedy: "2026-12-05T10:30:00.000Z" }],
  zrodlo: { utm_source: "google" },
};

const weryfikacjaNode = `import { createHmac, timingSafeEqual } from "node:crypto";

// body – surowa treść żądania (string), dokładnie tak, jak przyszła
export function poprawnyPodpis(sekret, body, naglowek, toleranciaS = 300) {
  const cz = Object.fromEntries(naglowek.split(",").map((c) => c.split("=", 2)));
  const t = Number(cz.t);
  if (!t || !cz.v1 || Math.abs(Date.now() / 1000 - t) > toleranciaS) return false;
  const oczekiwany = createHmac("sha256", sekret).update(\`\${t}.\${body}\`).digest();
  const otrzymany = Buffer.from(cz.v1, "hex");
  return otrzymany.length === oczekiwany.length && timingSafeEqual(otrzymany, oczekiwany);
}`;

const weryfikacjaPhp = `<?php
$body = file_get_contents('php://input');
$naglowek = $_SERVER['HTTP_X_PIECOMAT_SIGNATURE'] ?? '';
parse_str(str_replace(',', '&', $naglowek), $cz);
$t = (int)($cz['t'] ?? 0);
$oczekiwany = hash_hmac('sha256', $t . '.' . $body, getenv('PIECOMAT_SEKRET'));
if (!$t || abs(time() - $t) > 300 || !hash_equals($oczekiwany, $cz['v1'] ?? '')) {
  http_response_code(401); exit;
}
$lead = json_decode($body, true);
// Zapisz lead; ponowienia mają ten sam X-Piecomat-Idempotency-Key – nie twórz duplikatu.
http_response_code(200);`;

const Kod = ({ children }: { children: string }) => <pre className="overflow-x-auto rounded-xl bg-granat p-4 text-xs text-biel"><code>{children}</code></pre>;
const Sekcja = ({ id, tytul, children }: { id: string; tytul: string; children: React.ReactNode }) => (
  <section id={id} className="karta space-y-3 p-5 text-sm leading-relaxed"><h2 className="text-lg">{tytul}</h2>{children}</section>
);

export default async function Dokumentacja() {
  await wymagajRoli("instalator", "admin");
  const odstepy = domyslneUstawienia.odstepyS.map((s) => (s >= 60 ? `${s / 60} min` : `${s} s`)).join(", ");
  return (
    <>
      <Link href="/instalator/integracje" className="link text-sm">← Integracje</Link>
      <div className="mt-3"><TytulPanelu tytul="Dokumentacja API" opis="Odbiór zapytań webhookiem, pobieranie zapytań i zwrot statusów. Wersja 1." /></div>
      <nav className="mb-6 flex flex-wrap gap-3 text-sm" aria-label="Spis treści">
        {[["webhook", "Webhook"], ["podpis", "Podpis HMAC"], ["format", "Format zapytania"], ["ponowienia", "Ponowienia"], ["api", "API"], ["statusy", "Statusy"], ["bledy", "Kody błędów"], ["test", "Test"]].map(([id, t]) => <a key={id} href={`#${id}`} className="link">{t}</a>)}
      </nav>
      <div className="space-y-6">
        <Sekcja id="webhook" tytul="1. Webhook – jak wysyłamy zapytania">
          <p>Każde przydzielone Twojej firmie zapytanie wysyłamy metodą <code>POST</code> na adres ustawiony w <Link className="link" href="/instalator/integracje">Integracjach</Link>, z treścią JSON (<code>Content-Type: application/json</code>, UTF-8), w dwóch zdarzeniach:</p>
          <ol className="list-decimal space-y-1 pl-5">
            <li><code>zapytanie.przydzielone</code> – podgląd bez danych kontaktowych (gmina, powiat, dom, moc, zestaw, wycena, dotacja, termin). Na tej podstawie przyjmujesz albo odrzucasz zapytanie (panel albo <code>PATCH …/status</code>).</li>
            <li><code>zapytanie.przyjete</code> – pełne zapytanie z imieniem, telefonem, e-mailem i kodem pocztowym klienta, wysyłane dopiero po przyjęciu i pobraniu opłaty z portfela.</li>
          </ol>
          <ul className="list-disc space-y-1 pl-5">
            <li>Adres musi używać <code>https://</code> i wskazywać na serwer publiczny (adresy prywatne i lokalne są blokowane).</li>
            <li>Czekamy na odpowiedź maksymalnie 4 sekundy. Odpowiedz kodem <code>2xx</code> od razu po zapisaniu, a dalszą obsługę wykonaj w tle.</li>
            <li>Nie podążamy za przekierowaniami (<code>3xx</code> = błąd dostarczenia).</li>
          </ul>
          <p>Nagłówki:</p>
          <ul className="list-disc space-y-1 pl-5">
            <li><code>X-Piecomat-Signature: t=&lt;czas unix&gt;,v1=&lt;HMAC-SHA256 hex&gt;</code> – podpis (punkt 2),</li>
            <li><code>X-Piecomat-Event</code> – <code>zapytanie.przydzielone</code> albo <code>zapytanie.przyjete</code>,</li>
            <li><code>X-Piecomat-Idempotency-Key</code> – stały klucz zdarzenia, np. <code>PCM-2026-00001:webhook:&lt;id firmy&gt;</code> (przyjęcie: z końcówką <code>:kontakt</code>); ponowienia mają ten sam klucz,</li>
            <li><code>User-Agent: Piecomat-Webhook/1</code>.</li>
          </ul>
        </Sekcja>
        <Sekcja id="podpis" tytul="2. Podpis HMAC – weryfikacja">
          <p>Podpis to HMAC-SHA256 z ciągu <code>&lt;t&gt;.&lt;surowa treść żądania&gt;</code>, kluczem jest sekret webhooka (pokazywany raz przy zapisie adresu; możesz wygenerować nowy). Odrzucaj żądania z czasem <code>t</code> starszym niż 5 minut (ochrona przed powtórzeniem) i porównuj podpisy w stałym czasie. Licz podpis z surowej treści – nie z ponownie zserializowanego JSON-a.</p>
          <p className="font-semibold">Node.js</p>
          <Kod>{weryfikacjaNode}</Kod>
          <p className="font-semibold">PHP</p>
          <Kod>{weryfikacjaPhp}</Kod>
        </Sekcja>
        <Sekcja id="format" tytul="3. Format zapytania (wersja 1)">
          <p>Przykład struktury (dane fikcyjne). Pola bez danych mają wartość <code>null</code> – nie oznaczają zera. Kwoty są szacunkiem brutto w PLN; wiążąca cena powstaje po Twojej weryfikacji.</p>
          <p className="font-semibold">Podgląd – zdarzenie <code>zapytanie.przydzielone</code></p>
          <Kod>{JSON.stringify(podglad, null, 2)}</Kod>
          <p className="font-semibold">Pełne zapytanie – zdarzenie <code>zapytanie.przyjete</code></p>
          <Kod>{JSON.stringify(przyklad, null, 2)}</Kod>
          <ul className="list-disc space-y-1 pl-5">
            <li><code>typZapytania</code> – <code>wycena</code>, <code>ogledziny</code> albo <code>sprawdzenie_oferty</code>,</li>
            <li><code>moc</code>, <code>bom</code>, <code>wycena</code>, <code>dotacja</code> – migawka z chwili wysłania zapytania (to, co widział klient); <code>null</code> = do weryfikacji,</li>
            <li><code>numer</code> – identyfikator zapytania, używany w API,</li>
            <li><code>klient.telefon</code> – format E.164 (<code>+48…</code>),</li>
            <li><code>zgody</code> – zgody klienta z wersją treści; dane klienta wykorzystuj wyłącznie do obsługi tego zapytania,</li>
            <li><code>zrodlo</code> – parametry kampanii (UTM).</li>
          </ul>
        </Sekcja>
        <Sekcja id="ponowienia" tytul="4. Ponowienia i idempotencja">
          <p>Jeśli Twój serwer nie odpowie kodem <code>2xx</code>, ponawiamy wysyłkę (łącznie do {domyslneUstawienia.maksProb} prób, odstępy: {odstepy}; wartości ustawia nadzór). Po wyczerpaniu prób wysyłamy e-mail awaryjny, a zapytanie jest dostępne w panelu. Każda próba ma ten sam <code>X-Piecomat-Idempotency-Key</code> – zapisuj go i ignoruj powtórzenia. Log dostarczeń widzisz w Integracjach.</p>
        </Sekcja>
        <Sekcja id="api" tytul="5. API – uwierzytelnienie i metody">
          <p>Klucz API utworzysz w Integracjach (pokazujemy go raz; przechowujemy tylko skrót). Wysyłaj go w nagłówku <code>Authorization: Bearer pcm_…</code>. Klucz widzi wyłącznie zapytania przydzielone Twojej firmie; cudze zapytania zwracają <code>404</code>.</p>
          <p className="font-semibold">Pobranie zapytania</p>
          <Kod>{`GET /api/v1/zapytania/{numer}
Authorization: Bearer pcm_xxxxxxxx_...

200 → format z punktu 3 oraz: "status", "konfiguracja", "terminPrzyjecia", "plikiSprawdzone" (liczba sprawdzonych plików klienta; null przed przyjęciem zapytania).
Przed przyjęciem zapytania zwracamy podgląd (zdarzenie "zapytanie.przydzielone", "klient": null, bez kodu pocztowego).`}</Kod>
          <p className="font-semibold">Zmiana statusu</p>
          <Kod>{`PATCH /api/v1/zapytania/{numer}/status
Authorization: Bearer pcm_xxxxxxxx_...
Content-Type: application/json

{ "status": "oferta" }
{ "status": "odrzucone", "powod": "Poza obszarem działania" }

200 → { "numer": "PCM-2026-00001", "status": "oferta", "poprzedni": "kontakt" }`}</Kod>
        </Sekcja>
        <Sekcja id="statusy" tytul="6. Statusy">
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-pomocniczy uppercase"><tr><th className="py-1 pr-3">Wartość w API</th><th className="py-1">Znaczenie</th></tr></thead>
            <tbody className="divide-y divide-ramka">{STATUSY_API.map((s) => <tr key={s}><td className="py-1 pr-3"><code>{s.toLowerCase()}</code></td><td className="py-1">{ETYKIETY_STATUSU[s]}</td></tr>)}</tbody>
          </table>
          <p><code>przyjete</code> i <code>odrzucone</code> – tylko dla zapytania czekającego na przyjęcie; odrzucenie wymaga pola <code>powod</code> i przekazuje zapytanie dalej. Status pracy (np. <code>kontakt</code>) ustawiony przed przyjęciem oznacza przyjęcie.</p>
        </Sekcja>
        <Sekcja id="bledy" tytul="7. Kody błędów">
          <ul className="list-disc space-y-1 pl-5">
            <li><code>400</code> – niepoprawny JSON,</li>
            <li><code>401</code> – brak, nieprawidłowy albo unieważniony klucz API,</li>
            <li><code>404</code> – zapytanie nie istnieje albo nie jest przydzielone Twojej firmie,</li>
            <li><code>409</code> – niedozwolona zmiana statusu (np. zapytanie zamknięte),</li>
            <li><code>422</code> – niepoprawne dane (lista dozwolonych statusów w odpowiedzi),</li>
            <li><code>503</code> – usługa chwilowo niedostępna; spróbuj ponownie.</li>
          </ul>
          <p>Treść błędu: <code>{`{ "blad": "opis po polsku" }`}</code>.</p>
        </Sekcja>
        <Sekcja id="test" tytul="8. Test połączenia">
          <p>Przycisk „Test połączenia” w Integracjach wysyła zapytanie testowe <code>PCM-TEST-00000</code> z prawdziwym podpisem i nagłówkiem <code>X-Piecomat-Test: tak</code>. Zapytanie testowe nie jest prawdziwym zgłoszeniem – nie zapisuj go jako leada.</p>
        </Sekcja>
      </div>
    </>
  );
}
