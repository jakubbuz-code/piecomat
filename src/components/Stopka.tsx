import Link from "next/link";
import { Logo } from "@/components/Logo";
import { marka } from "@/config/marka";
import { UstawieniaCookies } from "@/components/BannerCookies";

export function Stopka() {
  return (
    <footer className="mt-20 bg-granat text-biel/80">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 md:grid-cols-4">
        <div className="md:col-span-2">
          <Logo wariant="ciemne" />
          <p className="mt-3 font-naglowek text-lg font-bold text-biel">{marka.haslo}</p>
          <p className="mt-4 max-w-md text-sm">{marka.zastrzezenie}</p>
        </div>
        <div className="text-sm">
          <p className="mb-3 font-semibold text-biel">Dla klientów</p>
          <ul className="space-y-1">
            <li><Link href="/dobor" className="inline-flex min-h-8 items-center hover:text-biel">Dobór ogrzewania</Link></li>
            <li><Link href="/porownaj" className="inline-flex min-h-8 items-center hover:text-biel">Porównywarki</Link></li>
            <li><Link href="/kalkulator" className="inline-flex min-h-8 items-center hover:text-biel">Koszt z montażem</Link></li>
            <li><Link href="/poradnik" className="inline-flex min-h-8 items-center hover:text-biel">Poradnik PDF o dotacjach</Link></li>
          </ul>
        </div>
        <div className="text-sm">
          <p className="mb-3 font-semibold text-biel">Piecomat</p>
          <ul className="space-y-1">
            <li><Link href="/dla-instalatorow" className="inline-flex min-h-8 items-center hover:text-biel">Dla instalatorów</Link></li>
            <li><Link href="/logowanie" className="inline-flex min-h-8 items-center hover:text-biel">Logowanie do panelu</Link></li>
            <li><Link href="/polityka-prywatnosci" className="inline-flex min-h-8 items-center hover:text-biel">Polityka prywatności</Link></li>
            <li><Link href="/regulamin" className="inline-flex min-h-8 items-center hover:text-biel">Regulamin</Link></li>
            <li><Link href="/regulamin-sprzedazy" className="inline-flex min-h-8 items-center hover:text-biel">Regulamin sprzedaży</Link></li>
            <li><UstawieniaCookies /></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10 px-4 py-4 text-center text-xs">© {new Date().getFullYear()} {marka.domena} · Wszystkie kwoty są szacunkiem. Wiążąca cena po weryfikacji instalatora.</div>
    </footer>
  );
}
