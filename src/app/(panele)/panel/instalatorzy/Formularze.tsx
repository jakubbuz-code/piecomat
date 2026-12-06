"use client";

import { useActionState } from "react";
import { akcjaLinkAktywacyjny, akcjaNip, akcjaOcenDokument, akcjaStatusKonta, type Stan } from "./akcje";
import { FormularzBezResetu } from "@/components/formularze/FormularzBezResetu";

const Komunikat = ({ s }: { s: Stan }) =>
  s?.blad ? <p role="alert" className="mt-2 text-sm font-semibold text-red-700">{s.blad}</p>
  : s?.ok ? <p role="status" className="mt-2 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{s.ok}</p> : null;

export function SprawdzenieNip({ id }: { id: string }) {
  const [s, akcja, trwa] = useActionState(akcjaNip.bind(null, id), undefined);
  return (
    <FormularzBezResetu action={akcja} stan={s} className="space-y-2">
      <label className="etykieta" htmlFor="nip-notatka">Gdzie i z jakim wynikiem sprawdzono</label>
      <textarea id="nip-notatka" name="notatka" className="pole min-h-20" maxLength={1000} required placeholder="Np. biała lista VAT: czynny, nazwa i adres zgodne; CEIDG: aktywna." />
      <button className="przycisk-drugi" disabled={trwa}>Oznacz NIP jako sprawdzony</button>
      <Komunikat s={s} />
    </FormularzBezResetu>
  );
}

export function DecyzjaKonta({ id, opcje }: { id: string; opcje: [string, string][] }) {
  const [s, akcja, trwa] = useActionState(akcjaStatusKonta.bind(null, id), undefined);
  return (
    <FormularzBezResetu action={akcja} stan={s} className="space-y-2">
      <label className="etykieta" htmlFor="powod-konta">Powód (wymagany przy odrzuceniu i zawieszeniu; trafia do firmy)</label>
      <textarea id="powod-konta" name="powod" className="pole min-h-16" maxLength={1000} />
      <div className="flex flex-wrap gap-2">
        {opcje.map(([st, etykieta], i) => <button key={st} name="status" value={st} className={i === 0 ? "przycisk" : "przycisk-drugi"} disabled={trwa}>{etykieta}</button>)}
      </div>
      <Komunikat s={s} />
    </FormularzBezResetu>
  );
}

export function NowyLink({ id, maHaslo }: { id: string; maHaslo: boolean }) {
  const [s, akcja, trwa] = useActionState(akcjaLinkAktywacyjny.bind(null, id), undefined);
  return (
    <FormularzBezResetu action={akcja} stan={s} className="space-y-2">
      {maHaslo && (
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="potwierdz" value="tak" required className="mt-1" />
          <span>Potwierdzam: firma prosiła o zmianę hasła, a tożsamość osoby zgłaszającej została sprawdzona.</span>
        </label>
      )}
      <button className="przycisk-drugi" disabled={trwa}>{maHaslo ? "Wyślij link do zmiany hasła" : "Wyślij nowy link do ustawienia hasła"}</button>
      <Komunikat s={s} />
    </FormularzBezResetu>
  );
}

export function OcenaDokumentu({ instalatorId, plikId }: { instalatorId: string; plikId: string }) {
  const [s, akcja, trwa] = useActionState(akcjaOcenDokument.bind(null, instalatorId, plikId), undefined);
  return (
    <FormularzBezResetu action={akcja} stan={s} className="mt-2 flex flex-wrap items-center gap-2">
      <input name="notatka" className="pole h-9 max-w-56 py-1 text-xs" placeholder="Uwaga (wymagana przy odrzuceniu)" aria-label="Uwaga do dokumentu" maxLength={500} />
      <button name="status" value="ZIELONY" className="przycisk-drugi px-3 py-1 text-xs" disabled={trwa}>Dokument OK</button>
      <button name="status" value="CZERWONY" className="przycisk-drugi px-3 py-1 text-xs" disabled={trwa}>Odrzuć</button>
      <Komunikat s={s} />
    </FormularzBezResetu>
  );
}
