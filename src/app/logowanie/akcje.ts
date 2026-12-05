"use server";

import { redirect } from "next/navigation";
import { zaloguj, wyloguj, potwierdzKod2fa, type WynikLogowania } from "@/lib/sesja";

const dalej = (w: WynikLogowania) => {
  if (w.rodzaj === "kod2fa") redirect("/logowanie/kod");
  if (w.rodzaj === "blad") return { blad: w.komunikat };
  if (w.sesja.ustaw2fa) redirect("/konto/2fa");
  redirect(w.sesja.rola === "instalator" ? "/instalator" : "/panel");
};

export async function akcjaLogowania(_: { blad: string } | undefined, fd: FormData) {
  return dalej(await zaloguj(String(fd.get("email") ?? ""), String(fd.get("haslo") ?? "")));
}

export async function akcjaKodu(_: { blad: string } | undefined, fd: FormData) {
  return dalej(await potwierdzKod2fa(String(fd.get("kod") ?? "")));
}

export async function akcjaWylogowania() {
  await wyloguj();
  redirect("/logowanie");
}
