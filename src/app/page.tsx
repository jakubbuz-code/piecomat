import { Logo } from "@/components/Logo";
import { marka } from "@/config/marka";

export default function StronaGlowna() {
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-6 px-5 py-16">
      <Logo />
      <h1 className="text-4xl">{marka.haslo}</h1>
      <p className="text-pomocniczy">Szkielet projektu. Ekrany fazy A są w budowie.</p>
    </main>
  );
}
