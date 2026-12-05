"use server";

import { redirect } from "next/navigation";
import { zaloguj, wyloguj } from "@/lib/sesja";

export async function akcjaLogowania(_: { blad: string } | undefined, fd: FormData) {
  const s = await zaloguj(String(fd.get("email") ?? ""), String(fd.get("haslo") ?? ""));
  if (!s) return { blad: "Nieprawidłowy e-mail lub hasło." };
  redirect(s.rola === "instalator" ? "/instalator" : "/panel");
}

export async function akcjaWylogowania() {
  await wyloguj();
  redirect("/logowanie");
}
