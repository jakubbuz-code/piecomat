"use client";

import { startTransition, useEffect, useRef, type ComponentProps, type SubmitEvent } from "react";

/** Czy stan akcji oznacza sukces (brak `blad`, pustych `bledy` i `ok: false`). */
export function stanSukcesu(stan: unknown): boolean {
  if (!stan || typeof stan !== "object") return false;
  const s = stan as { ok?: unknown; blad?: unknown; bledy?: unknown };
  if (s.blad) return false;
  if (s.bledy && typeof s.bledy === "object" && Object.keys(s.bledy).length > 0) return false;
  return s.ok !== false;
}

/**
 * Formularz akcji serwera bez automatycznego resetu po wysłaniu (React 19 czyści pola formularza po każdej akcji,
 * także po błędzie walidacji – znikały wybory list rozwijanych, zaznaczenia i wpisany tekst).
 * Z JS wysyłamy przez `startTransition` (bez resetu); pola są czyszczone (`reset()`) tylko po sukcesie – jak dotąd.
 * Bez JS działa zwykłe `action`. Własny `onSubmit` (np. `confirm`) wywoływany jest najpierw; `preventDefault` w nim anuluje wysyłkę.
 * `stan` – stan z `useActionState` tej akcji (do rozpoznania sukcesu); bez niego formularz nigdy nie jest czyszczony.
 */
export function FormularzBezResetu({ action, stan, onSubmit, ...reszta }: Omit<ComponentProps<"form">, "action"> & {
  action: (dane: FormData) => void;
  stan?: unknown;
}) {
  const formularz = useRef<HTMLFormElement>(null);
  const poprzedni = useRef(stan);
  useEffect(() => {
    if (stan === poprzedni.current) return;
    poprzedni.current = stan;
    if (stanSukcesu(stan)) formularz.current?.reset();
  }, [stan]);

  const wyslij = (e: SubmitEvent<HTMLFormElement>) => {
    onSubmit?.(e);
    if (e.defaultPrevented) return;
    e.preventDefault();
    const nadawca = e.submitter;
    const dane = new FormData(e.currentTarget, nadawca ?? undefined);
    startTransition(() => action(dane));
  };

  return <form ref={formularz} {...reszta} action={action} onSubmit={wyslij} />;
}
