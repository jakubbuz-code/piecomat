"use server";

import { redirect } from "next/navigation";
import { jwtVerify } from "jose";
import { bazaDostepna, db } from "@/lib/db";
import { odswiezSesje, pobierzSesje } from "@/lib/sesja";
import { sprawdzTotp } from "@/lib/auth/totp";
import { zaszyfruj } from "@/lib/sekrety";
import { kluczKonfiguracji2fa } from "./klucz";

export async function potwierdz2fa(_: { blad: string } | undefined, fd: FormData) {
  const s = await pobierzSesje();
  if (!s?.uid || !bazaDostepna()) redirect("/logowanie");
  let sekret: string | undefined;
  try {
    // Sekret oczekujący na potwierdzenie przychodzi w podpisanym tokenie (10 min), związanym z kontem.
    const { payload } = await jwtVerify(String(fd.get("t") ?? ""), kluczKonfiguracji2fa());
    if (payload.uid === s.uid && typeof payload.s === "string") sekret = payload.s;
  } catch { sekret = undefined; }
  if (!sekret) return { blad: "Klucz wygasł. Odśwież stronę i dodaj konto w aplikacji ponownie." };
  if (!sprawdzTotp(sekret, String(fd.get("kod") ?? ""))) return { blad: "Kod się nie zgadza. Sprawdź, czy zegar w telefonie ustawia się automatycznie." };
  await db().$transaction([
    db().uzytkownik.update({ where: { id: s.uid }, data: { totpSekret: zaszyfruj(sekret) } }),
    db().logAudytu.create({ data: { akcja: "konto.2fa.wlaczone", obiekt: "Uzytkownik", obiektId: s.email, uzytkownikId: s.uid } }),
  ]);
  await odswiezSesje(s.uid);
  redirect(s.rola === "instalator" ? "/instalator" : "/panel");
}
