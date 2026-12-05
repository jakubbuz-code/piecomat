import Link from "next/link";
import { Tabela, TytulPanelu } from "@/components/panel/Powloka";
import { Odznaka } from "@/components/ui/Odznaka";
import { Uwaga } from "@/components/ui/Sekcja";
import { wymagajRoli } from "@/lib/sesja";
import { bazaDostepna, db } from "@/lib/db";
import { dataGodzina } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function SkrzynkaNadawcza({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await wymagajRoli("nadzor", "admin");
  const sp = await searchParams;
  const szablon = typeof sp.szablon === "string" ? sp.szablon.slice(0, 60) : undefined;
  const lista = bazaDostepna() ? await db().wiadomoscEmail.findMany({ where: szablon ? { szablon } : {}, orderBy: { utworzono: "desc" }, take: 100 }) : [];
  return (
    <>
      <TytulPanelu tytul="Skrzynka nadawcza e-mail" opis="Ostatnie 100 wiadomości. Dostawca e-mail nie jest wybrany: wiadomości ze statusem „atrapa” nie zostały wysłane." />
      <div className="mb-4"><Uwaga>Konfiguracja docelowa: zmienne środowiskowe EMAIL_DOSTAWCA, EMAIL_NADAWCA i SMTP_* (po wyborze dostawcy). Treści zawierają dane osobowe – podgląd tylko dla nadzoru.</Uwaga></div>
      {szablon && <p className="mb-3 text-sm">Filtr: <strong>{szablon}</strong> · <Link className="link" href="/panel/emaile">pokaż wszystkie</Link></p>}
      <Tabela naglowki={["Kiedy", "Do", "Temat", "Szablon", "Status"]}>
        {lista.length === 0 && <tr><td colSpan={5} className="px-4 py-6 text-pomocniczy">Brak wiadomości.</td></tr>}
        {lista.map((w) => (
          <tr key={w.id}>
            <td className="px-4 py-3 whitespace-nowrap">{dataGodzina(w.utworzono)}</td>
            <td className="px-4 py-3">{w.do}</td>
            <td className="px-4 py-3"><Link className="link" href={`/panel/emaile/${w.id}`}>{w.temat}</Link></td>
            <td className="px-4 py-3"><Link className="link text-xs" href={`/panel/emaile?szablon=${encodeURIComponent(w.szablon)}`}>{w.szablon}</Link></td>
            <td className="px-4 py-3"><Odznaka rodzaj={w.status === "WYSLANO" ? "ok" : w.status === "BLAD" ? "blad" : "demo"}>{w.status === "ATRAPA" ? "atrapa – nie wysłano" : w.status.toLowerCase()}</Odznaka></td>
          </tr>
        ))}
      </Tabela>
    </>
  );
}
