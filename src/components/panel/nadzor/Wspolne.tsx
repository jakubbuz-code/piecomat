import Link from "next/link";
import { Odznaka } from "@/components/ui/Odznaka";
import { etykietaStatusu } from "@/lib/demo/operacje";
import type { Instalator, Licencja, StatusZapytania } from "@/lib/typy";

/** „Dziś” w wersji pokazowej (zgodnie z danymi demo). */
export const DZIS = new Date("2026-12-05T12:00:00Z");

export function KomunikatDemo({ children }: { children?: React.ReactNode }) {
  return (
    <p role="note" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      {children ?? "W wersji pokazowej zmiany nie są zapisywane. Dane na tym ekranie są pokazowe."}
    </p>
  );
}

export function Sekcja({ tytul, opis, children }: { tytul: string; opis?: string; children: React.ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="text-xl">{tytul}</h2>
      {opis && <p className="mt-1 mb-3 text-sm text-pomocniczy">{opis}</p>}
      <div className={opis ? "" : "mt-3"}>{children}</div>
    </section>
  );
}

/** Przełącznik pokazowy (bez zapisu). */
export function Przelacznik({ nazwa, wlaczony, opis }: { nazwa: string; wlaczony: boolean; opis?: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 py-2">
      <input type="checkbox" defaultChecked={wlaczony} className="mt-1 h-5 w-5 accent-zar" />
      <span><span className="font-semibold">{nazwa}</span>{opis && <span className="block text-sm text-pomocniczy">{opis}</span>}</span>
    </label>
  );
}

export function OdznakaStatusu({ status }: { status: StatusZapytania }) {
  const rodzaj = status === "do_recznego_przydzialu" ? "weryfikacja" : status === "wygasle" || status === "odrzucone" || status === "przegrana" ? "neutralna" : "partner";
  return <Odznaka rodzaj={rodzaj}>{etykietaStatusu[status]}</Odznaka>;
}

export function StatusInstalatora(i: Instalator): "aktywny" | "wstrzymany" | "do aktywacji" {
  if (i.wstrzymany) return "wstrzymany";
  return i.aktywny ? "aktywny" : "do aktywacji";
}

export function OdznakaInstalatora({ i }: { i: Instalator }) {
  const s = StatusInstalatora(i);
  return <Odznaka rodzaj={s === "wstrzymany" ? "blad" : s === "do aktywacji" ? "weryfikacja" : "partner"}>{s}</Odznaka>;
}

/** Ile dni do daty (dodatnie = w przyszłości) względem DZIS. */
export function dniDo(dataIso: string) {
  return Math.ceil((new Date(dataIso).getTime() - DZIS.getTime()) / 86400000);
}

export function wygasa30(i: Instalator) {
  return i.certyfikaty.filter((c) => dniDo(c.wazneDo) <= 30);
}

const kolorLicencji: Record<Licencja, { kropka: string; tekst: string }> = {
  zielony: { kropka: "bg-emerald-600", tekst: "zielony – zdjęcia i schematy do użycia" },
  zolty: { kropka: "bg-amber-400", tekst: "żółty – tylko za zgodą / z ograniczeniami" },
  czerwony: { kropka: "bg-red-600", tekst: "czerwony – brak licencji, nie używać" },
};

export function SwiatloLicencji({ licencja, pelna }: { licencja: Licencja; pelna?: boolean }) {
  const k = kolorLicencji[licencja];
  return (
    <span className="inline-flex items-center gap-2 text-sm">
      <span className={`inline-block h-3 w-3 rounded-full ${k.kropka}`} aria-hidden />
      {pelna ? k.tekst : licencja}
    </span>
  );
}

export function Pigulki({ pozycje }: { pozycje: { href: string; etykieta: string; aktywna: boolean }[] }) {
  return (
    <nav className="mb-4 flex flex-wrap gap-2" aria-label="Filtr">
      {pozycje.map((p) => (
        <Link key={p.href} href={p.href} aria-current={p.aktywna ? "page" : undefined}
          className={`rounded-full border px-3 py-1.5 text-sm font-semibold ${p.aktywna ? "border-granat bg-granat text-biel" : "border-popiol bg-white text-granat hover:border-granat/40"}`}>
          {p.etykieta}
        </Link>
      ))}
    </nav>
  );
}

/** Przycisk pokazowy – nic nie zapisuje. */
export function PrzyciskDemo({ children, drugi, tryb = "button" }: { children: React.ReactNode; drugi?: boolean; tryb?: "button" | "submit" }) {
  return <button type={tryb} className={`${drugi ? "przycisk-drugi" : "przycisk"} min-h-10 px-4 text-sm`}>{children}</button>;
}

export function PolePoziom({ procent, etykieta, wartosc }: { procent: number; etykieta: string; wartosc: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[110px_1fr_70px] items-center gap-3 text-sm sm:grid-cols-[170px_1fr_80px]">
      <span className="truncate">{etykieta}</span>
      <span className="h-5 rounded bg-popiol"><span className="block h-5 rounded bg-granat" style={{ width: `${Math.max(2, Math.min(100, procent))}%` }} /></span>
      <span className="text-right font-semibold">{wartosc}</span>
    </div>
  );
}
